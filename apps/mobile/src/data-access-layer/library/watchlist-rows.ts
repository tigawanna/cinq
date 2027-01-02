import type { MediaType } from "@cinq/tmdb";
import type { MediaLike } from "@/types/unified-media";
import type { LibraryData } from "./backup/format";
import type { LibraryDb, Reader, Transaction } from "./database/database";
import type { ItemRow, ListRow } from "./database/tables";
import { DEFAULT_LIST_ID, toWatchlistItem, watchlistKey, type Watchlist, type WatchlistItem } from "./lists";
import { updateMovieStatus, updateShowStatus } from "./progress/list-status";
import { insertEpisodeTicks, insertMovieTicks } from "./progress/ticks";
import { keepNames, needEpisodes } from "./progress/tracked-rows";

/* ---------- part of a larger change ---------- */

/** Whether a title is in any list. */
export const isInAList = async (reader: Reader, type: MediaType, id: number) =>
  (await reader.rows("list_items", "WHERE media_type = ? AND tmdb_id = ? LIMIT 1", [type, id])).length > 0;

const toItemRow = ({ id: tmdb_id, ...item }: WatchlistItem): ItemRow => ({
  tmdb_id,
  ...item,
  key: watchlistKey(item.media_type, tmdb_id, item.list_id),
  status: null,
  status_at: null,
});

/** Yours alone, until you say otherwise. */
const toListRow = ({ id, name, created_at }: Pick<ListRow, "id" | "name" | "created_at">): ListRow => ({
  id,
  name,
  visibility: "private",
  show_status: false,
  created_at,
});

/** Gives titles that were just added the status that follows from what was watched. */
async function updateStatus(tx: Transaction, titles: readonly Pick<WatchlistItem, "media_type" | "id">[], mode: "exact" | "raise") {
  const ids = (type: MediaType) => titles.filter((title) => title.media_type === type).map((title) => title.id);
  await updateMovieStatus(tx, ids("movie"), mode);
  await updateShowStatus(tx, ids("tv"), mode);
}

/** The default list gets its row here, when something is first put in it. */
async function needList(tx: Transaction, id: string) {
  if ((await tx.rows("lists", "WHERE id = ?", [id])).length > 0) return;
  if (id !== DEFAULT_LIST_ID) throw new Error("This list doesn't exist any more.");
  await tx.insert("lists", [toListRow({ id, name: null, created_at: 0 })]);
}

/** Puts a title in its list. If it is there already, that one stays. */
export async function addToList(tx: Transaction, item: WatchlistItem) {
  await needList(tx, item.list_id);
  await tx.insert("list_items", [toItemRow(item)]);
  await updateStatus(tx, [item], "raise");
}

/* ---------- writes ---------- */

/** Adds the title to the list, or takes it out if it is there. */
export function toggleInList({ db, media, listId }: { db: LibraryDb; media: MediaLike; listId: string }) {
  return db.write(async (tx) => {
    const taken = await tx.run(
      "list_items",
      "DELETE FROM list_items WHERE list_id = ? AND media_type = ? AND tmdb_id = ?",
      [listId, media.media_type, media.id],
    );
    if (taken === 0) await addToList(tx, toWatchlistItem(media, listId));
  });
}

/** Puts a title back as it was, for undo. */
export function restoreToList({ db, item }: { db: LibraryDb; item: WatchlistItem }) {
  return db.write((tx) => addToList(tx, item));
}

/** Creates a list, with `media` as its first title if given. */
export async function createWatchlist({ db, name, media }: { db: LibraryDb; name: string; media?: MediaLike }) {
  const list: Watchlist = { id: crypto.randomUUID(), name, created_at: Date.now() };
  await db.write(async (tx) => {
    await tx.insert("lists", [toListRow(list)]);
    if (media) await addToList(tx, toWatchlistItem(media, list.id));
  });
  return list;
}

export function renameWatchlist({ db, id, name }: { db: LibraryDb; id: string; name: string }) {
  return db.write(async (tx) => {
    await needList(tx, id);
    await tx.run("lists", "UPDATE lists SET name = ? WHERE id = ?", [name, id]);
  });
}

/** Decides who else can see a list. It counts once the list has synced, and not without an account. */
export function shareWatchlist({
  db,
  id,
  visibility,
  show_status,
}: { db: LibraryDb; id: string } & Pick<ListRow, "visibility" | "show_status">) {
  return db.write(async (tx) => {
    await needList(tx, id);
    await tx.run("lists", "UPDATE lists SET visibility = ?, show_status = ? WHERE id = ?", [visibility, Number(show_status), id]);
  });
}

/** Deletes the list and what is in it. */
export function deleteWatchlist({ db, id }: { db: LibraryDb; id: string }) {
  return db.write(async (tx) => {
    await tx.run("list_items", "DELETE FROM list_items WHERE list_id = ?", [id]);
    await tx.run("lists", "DELETE FROM lists WHERE id = ?", [id]);
  });
}

/** Adds a list for every list of `incoming` that isn't here, and returns how many that were. */
async function mergeLists(tx: Transaction, incoming: LibraryData) {
  const names = new Map((await tx.rows("lists")).map((list) => [list.id, list.name]));
  // The default list can be here without a name, and then it gets this one.
  const added = incoming.lists.filter((list) => !names.get(list.id));
  await tx.insert("lists", added.map(toListRow), "DO UPDATE SET name = excluded.name WHERE name IS NULL");
  for (const id of new Set(incoming.items.map((item) => item.list_id))) await needList(tx, id);
  return added.length;
}

const ROWS_AT_ONCE = 1000;

/**
 * Adds what an export file has and this phone doesn't. Never changes or removes what is here. It is one
 * transaction: when it stops halfway, nothing was added.
 */
export function mergeLibrary({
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
  return db.write(async (tx) => {
    const lists = await mergeLists(tx, incoming);
    const { items, muted_titles } = incoming;
    const movies = incoming.watched_movies.map(({ id: tmdb_id, watched_at }) => ({ tmdb_id, watched_at }));
    const total = items.length + incoming.watched_episodes.length + movies.length + muted_titles.length;
    let done = 0;

    /** Returns how many of the rows weren't here yet. */
    async function add<T>(rows: readonly T[], insert: (part: readonly T[]) => Promise<number>) {
      let added = 0;
      for (let start = 0; start < rows.length; start += ROWS_AT_ONCE) {
        const part = rows.slice(start, start + ROWS_AT_ONCE);
        added += await insert(part);
        done += part.length;
        onProgress?.(done / total);
      }
      return added;
    }

    await keepNames(tx, incoming.names ?? []);
    const added = await add(items, (part) => tx.insert("list_items", part.map(toItemRow)));
    // What was unticked here and is still to be removed on Trakt stays that way when Trakt is who says it.
    const episodes = await add(incoming.watched_episodes, (part) =>
      trakt ? tx.insert("watched_episodes", part.map((row) => ({ ...row, trakt }))) : insertEpisodeTicks(tx, part),
    );
    const watchedMovies = await add(movies, (part) =>
      trakt ? tx.insert("watched_movies", part.map((row) => ({ ...row, trakt }))) : insertMovieTicks(tx, part),
    );
    await add(muted_titles, (part) =>
      tx.insert("muted_titles", part.map(({ id: tmdb_id, media_type, muted_at }) => ({ media_type, tmdb_id, muted_at }))),
    );
    await updateStatus(tx, items, "raise");
    // Trakt has all of the history. A file can be older than what a list says already.
    const mode = trakt ? "exact" : "raise";
    await updateShowStatus(tx, incoming.watched_episodes.map((row) => row.show_id), mode);
    await updateMovieStatus(tx, movies.map((row) => row.tmdb_id), mode);
    await needEpisodes(tx, incoming.watched_episodes.map((row) => row.show_id));
    return { lists, added, skipped: items.length - added, watched: episodes + watchedMovies };
  });
}
