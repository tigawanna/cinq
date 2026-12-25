import { app } from "@cinq/db/jazz";
import type { MediaType } from "@cinq/tmdb";
import type { Db } from "jazz-tools";
import type { MediaLike } from "@/types/unified-media";
import type { LibraryData } from "./backup/format";
import type { LibraryDb } from "./jazz";
import { ownLists, toListsAndItems, toMuted, toWatchedEpisodes, toWatchedMovies, type Reader } from "./library";
import { DEFAULT_LIST_ID, summarizeLists, toWatchlistItem, type Watchlist, type WatchlistItem } from "./lists";
import { episodeKey, titleKey } from "./progress/keys";

export type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Runs `work` in one Jazz transaction. Resolves once it is stored on this phone. */
export async function write<T>({ db }: LibraryDb, work: (tx: Transaction) => Promise<T>): Promise<T> {
  return (await db.transaction(work)).wait({ tier: "local" });
}

/* ---------- Jazz rows ---------- */

/** The rows of a title in your own lists: in one of them, or in all. */
export async function readItemRows(reader: Reader, account: string, type: MediaType, id: number, listId?: string) {
  const title = app.watchlist_items.where({ media_type: type, tmdb_id: id });
  const lists = app.watchlists.where({ "$createdBy.account": account, ...(listId && { key: listId }) });
  return (await reader.all(lists.include({ items: title }))).flatMap((list) => list.items);
}

const readListRows = (reader: Reader, account: string, listId: string) =>
  reader.all(app.watchlists.where({ "$createdBy.account": account, key: listId }));

/** The Jazz id of a list. The default list gets its row here, when something is first put in it. */
async function findList(tx: Transaction, account: string, listId: string): Promise<string> {
  const [list] = await readListRows(tx, account, listId);
  if (list) return list.id;
  if (listId !== DEFAULT_LIST_ID) throw new Error("This list doesn't exist any more.");
  return tx.insert(app.watchlists, { key: listId, created_at: new Date(0) }).id;
}

function insertItem(tx: Transaction, list_id: string, item: WatchlistItem) {
  const { id: tmdb_id, media_type, title, poster_path, backdrop_path, release_date, vote_average } = item;
  const facts = { title, poster_path, backdrop_path, release_date, vote_average };
  tx.insert(app.watchlist_items, { list_id, tmdb_id, media_type, ...facts, added_at: new Date(item.added_at) });
}

/** Where a title goes when nobody picked a list: the default list or, once that is deleted, the one added to last. */
export async function pickList(tx: Transaction, account: string): Promise<string> {
  const { lists, items } = toListsAndItems(await tx.all(ownLists(account)));
  const summaries = summarizeLists(lists, items);
  return (summaries.find((list) => list.id === DEFAULT_LIST_ID) ?? summaries[0])?.id ?? DEFAULT_LIST_ID;
}

/** Puts a title in its list, as part of a larger change. */
export async function addToList(tx: Transaction, account: string, item: WatchlistItem) {
  insertItem(tx, await findList(tx, account, item.list_id), item);
}

/* ---------- writes ---------- */

/** Adds the title to the list, or takes it out if it is there. */
export function toggleInList({ db, media, listId }: { db: LibraryDb; media: MediaLike; listId: string }) {
  return write(db, async (tx) => {
    const rows = await readItemRows(tx, db.account, media.media_type, media.id, listId);
    for (const row of rows) tx.delete(app.watchlist_items, row.id);
    if (rows.length === 0) await addToList(tx, db.account, toWatchlistItem(media, listId));
  });
}

/** Puts a title back as it was, for undo. */
export function restoreToList({ db, item }: { db: LibraryDb; item: WatchlistItem }) {
  return write(db, async (tx) => {
    const rows = await readItemRows(tx, db.account, item.media_type, item.id, item.list_id);
    if (rows.length === 0) await addToList(tx, db.account, item);
  });
}

/** Creates a list, with `media` as its first title if given. */
export async function createWatchlist({ db, name, media }: { db: LibraryDb; name: string; media?: MediaLike }) {
  const list: Watchlist = { id: crypto.randomUUID(), name, created_at: Date.now() };
  await write(db, async (tx) => {
    const row = tx.insert(app.watchlists, { key: list.id, name, created_at: new Date(list.created_at) });
    if (media) insertItem(tx, row.id, toWatchlistItem(media, list.id));
  });
  return list;
}

export function renameWatchlist({ db, id, name }: { db: LibraryDb; id: string; name: string }) {
  return write(db, async (tx) => {
    const rows = await readListRows(tx, db.account, id);
    const ids = rows.length > 0 ? rows.map((row) => row.id) : [await findList(tx, db.account, id)];
    for (const row of ids) tx.update(app.watchlists, row, { name });
  });
}

/** Deletes the list and what is in it. */
export function deleteWatchlist({ db, id }: { db: LibraryDb; id: string }) {
  return write(db, async (tx) => {
    for (const list of await tx.all(ownLists(db.account).where({ key: id }))) {
      for (const item of list.items) tx.delete(app.watchlist_items, item.id);
      tx.delete(app.watchlists, list.id);
    }
  });
}

/** Adds what an export file has and this phone doesn't. Never changes or removes what is here. */
export function mergeLibrary({ db, incoming }: { db: LibraryDb; incoming: LibraryData }) {
  return write(db, async (tx) => {
    const rows = await tx.all(ownLists(db.account));
    const listIds = new Map(rows.map((row) => [row.key, row.id]));
    const known = new Set(toListsAndItems(rows).items.map((item) => item.key));
    const result = { lists: 0, added: 0, skipped: 0, watched: 0 };

    for (const { id, name, created_at } of incoming.lists) {
      // The default list can be here without a name.
      const unnamed = rows.filter((row) => row.key === id && row.name === null);
      for (const row of unnamed) tx.update(app.watchlists, row.id, { name });
      const isNew = !listIds.has(id);
      if (isNew) listIds.set(id, tx.insert(app.watchlists, { key: id, name, created_at: new Date(created_at) }).id);
      if (isNew || unnamed.length > 0) result.lists += 1;
    }
    for (const item of incoming.items) {
      if (known.has(item.key)) {
        result.skipped += 1;
        continue;
      }
      known.add(item.key);
      const listId = listIds.get(item.list_id) ?? (await findList(tx, db.account, item.list_id));
      listIds.set(item.list_id, listId);
      insertItem(tx, listId, item);
      result.added += 1;
    }

    const shows = toWatchedEpisodes(await tx.all(app.watched_episodes));
    const episodes = new Set([...shows.values()].flatMap((show) => [...show.keys()]));
    for (const { show_id, season, episode, watched_at } of incoming.watched_episodes) {
      const key = episodeKey(show_id, season, episode);
      if (episodes.has(key)) continue;
      episodes.add(key);
      tx.insert(app.watched_episodes, { show_id, season, episode, watched_at: new Date(watched_at) });
      result.watched += 1;
    }
    const movies = new Set(toWatchedMovies(await tx.all(app.watched_movies)).keys());
    for (const { id: tmdb_id, watched_at } of incoming.watched_movies) {
      if (movies.has(tmdb_id)) continue;
      movies.add(tmdb_id);
      tx.insert(app.watched_movies, { tmdb_id, watched_at: new Date(watched_at) });
      result.watched += 1;
    }
    const muted = new Set(toMuted(await tx.all(app.muted_titles)).keys());
    for (const { id: tmdb_id, media_type, muted_at } of incoming.muted_titles) {
      const key = titleKey(media_type, tmdb_id);
      if (muted.has(key)) continue;
      muted.add(key);
      tx.insert(app.muted_titles, { tmdb_id, media_type, muted_at: new Date(muted_at) });
    }
    return result;
  });
}
