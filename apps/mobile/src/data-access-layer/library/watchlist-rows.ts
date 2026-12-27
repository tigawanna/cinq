import { app } from "@cinq/db/jazz";
import type { MediaType } from "@cinq/tmdb";
import type { Db } from "jazz-tools";
import type { MediaLike } from "@/types/unified-media";
import type { LibraryData } from "./backup/format";
import type { LibraryDb } from "./jazz";
import { ownLists, readLibrary, toListsAndItems, type Reader } from "./library";
import { DEFAULT_LIST_ID, summarizeLists, toWatchlistItem, type Watchlist, type WatchlistItem } from "./lists";
import { episodeKey, titleKey } from "./progress/keys";
import { bySeason, changeSeason } from "./progress/season-rows";

export type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** The last write of each open session. */
const lastWrites = new WeakMap<Db, Promise<unknown>>();

/**
 * Runs `work` in one Jazz transaction. Resolves once it is stored on this phone.
 *
 * One at a time: a watched season is read, changed and written as a whole, so a tick and a sync that
 * overlap would undo each other. Never call it inside `work`, because that would wait forever.
 */
export function write<T>({ db }: LibraryDb, work: (tx: Transaction) => Promise<T>): Promise<T> {
  const last = lastWrites.get(db) ?? Promise.resolve();
  const done = last.then(async () => (await db.transaction(work)).wait({ tier: "local" }));
  lastWrites.set(db, done.catch(() => undefined));
  return done;
}

/** Jazz advises 10 to 50 rows: a transaction gets slower faster than it gets larger. */
export const ROWS_AT_ONCE = 50;

/** For many rows. One large transaction would freeze the app on a phone until it is done. */
export async function writeInParts(
  db: LibraryDb,
  changes: readonly ((tx: Transaction) => unknown)[],
  onProgress?: (done: number) => void,
) {
  for (let start = 0; start < changes.length; start += ROWS_AT_ONCE) {
    const part = changes.slice(start, start + ROWS_AT_ONCE);
    await write(db, async (tx) => {
      for (const change of part) await change(tx);
    });
    onProgress?.(Math.min(1, (start + part.length) / changes.length));
    // Taps and the screen get their turn.
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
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

/** Adds a list for every list of `incoming` that isn't here, and returns the Jazz id of each list it uses. */
function mergeLists({ db, incoming }: { db: LibraryDb; incoming: LibraryData }) {
  return write(db, async (tx) => {
    const rows = await tx.all(ownLists(db.account));
    const ids = new Map(rows.map((row) => [row.key, row.id]));
    let added = 0;
    for (const { id, name, created_at } of incoming.lists) {
      // The default list can be here without a name.
      const unnamed = rows.filter((row) => row.key === id && row.name === null);
      for (const row of unnamed) tx.update(app.watchlists, row.id, { name });
      const isNew = !ids.has(id);
      if (isNew) ids.set(id, tx.insert(app.watchlists, { key: id, name, created_at: new Date(created_at) }).id);
      if (isNew || unnamed.length > 0) added += 1;
    }
    for (const { list_id } of incoming.items) {
      if (!ids.has(list_id)) ids.set(list_id, await findList(tx, db.account, list_id));
    }
    return { ids, added };
  });
}

/**
 * Adds what an export file has and this phone doesn't. Never changes or removes what is here. It
 * writes in parts, so when it stops halfway, doing it again adds the rest.
 */
export async function mergeLibrary({
  db,
  incoming,
  trakt = null,
  onProgress,
}: {
  db: LibraryDb;
  incoming: LibraryData;
  /** `seen` for what a sync found in the history on Trakt. */
  trakt?: "seen" | null;
  /** From 0 to 1. */
  onProgress?: (done: number) => void;
}) {
  const here = await readLibrary(db);
  const adds: ((tx: Transaction) => unknown)[] = [];
  /** The rows that aren't here, each once. */
  const isNew = (known: Set<string | number>, key: string | number) => !known.has(key) && Boolean(known.add(key));

  const lists = await mergeLists({ db, incoming });
  const itemKeys = new Set<string | number>(here.items.map((item) => item.key));
  const items = incoming.items.filter((item) => isNew(itemKeys, item.key));
  for (const item of items) adds.push((tx) => insertItem(tx, lists.ids.get(item.list_id)!, item));

  const known = new Set<string | number>([...here.watchedEpisodes.values()].flatMap((show) => [...show.keys()]));
  const episodes = incoming.watched_episodes.filter((row) => isNew(known, episodeKey(row.show_id, row.season, row.episode)));
  for (const { show_id, season, rows } of bySeason(episodes)) {
    adds.push((tx) =>
      changeSeason(tx, show_id, season, ({ watched }) => {
        // Ticked while the import was running: that one stays.
        for (const { episode, watched_at } of rows) if (!watched.has(episode)) watched.set(episode, { watched_at, trakt });
      }),
    );
  }
  let watched = episodes.length;
  const movies = new Set<string | number>(here.watchedMovies.keys());
  for (const { id: tmdb_id, watched_at } of incoming.watched_movies) {
    if (!isNew(movies, tmdb_id)) continue;
    watched += 1;
    adds.push((tx) => tx.insert(app.watched_movies, { tmdb_id, watched_at: new Date(watched_at), trakt }));
  }
  const muted = new Set<string | number>(here.muted.keys());
  for (const { id: tmdb_id, media_type, muted_at } of incoming.muted_titles) {
    if (!isNew(muted, titleKey(media_type, tmdb_id))) continue;
    adds.push((tx) => tx.insert(app.muted_titles, { tmdb_id, media_type, muted_at: new Date(muted_at) }));
  }

  await writeInParts(db, adds, onProgress);
  return { lists: lists.added, added: items.length, skipped: incoming.items.length - items.length, watched };
}
