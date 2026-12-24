import {
  mutedTitles,
  watchedEpisodes,
  watchedMovies,
  watchlistItems,
  watchlists,
} from "@cinq/db/phone/private-lists";
import type { MediaType } from "@cinq/tmdb";
import { desc, eq, sql } from "drizzle-orm";
import type { MediaLike } from "@/types/unified-media";
import type { LibraryData } from "../event-sourced/backup/format";
import {
  DEFAULT_LIST_ID,
  watchlistKey,
  type Watchlist,
  type WatchlistData,
  type WatchlistItem,
  type WatchlistSummary,
} from "../event-sourced/rows/watchlist-rows";
import type { SqliteDb } from "./database";
import { insertMissing, insertMissingProgress } from "./insert-missing";
import type { AppDatabase } from "./open-database";
import { toWatchlistItem } from "./to-watchlist-item";

/* ---------- writes: each is one SQLite transaction ---------- */

/** Adds the title to the list, or takes it out if it is there. Resolves once it is on disk. */
export async function toggleInList({ db: lists, media, listId }: { db: SqliteDb; media: MediaLike; listId: string }) {
  const { db, events, savedTitles } = lists;
  const key = watchlistKey(media.media_type, media.id, listId);
  const save = !savedTitles.has(key);
  savedTitles.show(key, save);
  try {
    await events.transaction(() => {
      if (save) db.insert(watchlistItems).values(toWatchlistItem(media, listId)).onConflictDoNothing().run();
      else db.delete(watchlistItems).where(eq(watchlistItems.key, key)).run();
    });
  } catch (error) {
    savedTitles.reload();
    throw error;
  }
}

/** Puts a title back as it was, for undo. */
export async function restoreToList({ db: { db, events, savedTitles }, item }: { db: SqliteDb; item: WatchlistItem }) {
  savedTitles.show(item.key, true);
  try {
    await events.transaction(() => {
      db.insert(watchlistItems).values(item).onConflictDoNothing().run();
    });
  } catch (error) {
    savedTitles.reload();
    throw error;
  }
}

/** Creates a list, with `media` as its first title if given. */
export async function createWatchlist({ db: { db, events }, name, media }: { db: SqliteDb; name: string; media?: MediaLike }) {
  const list: Watchlist = { id: crypto.randomUUID(), name, created_at: Date.now() };
  await events.transaction(() => {
    db.insert(watchlists).values(list).run();
    if (media) db.insert(watchlistItems).values(toWatchlistItem(media, list.id)).run();
  });
  return list;
}

/** The default list only gets a row here. */
export async function renameWatchlist({ db: { db, events }, id, name }: { db: SqliteDb; id: string; name: string }) {
  await events.transaction(() => {
    db.insert(watchlists)
      .values({ id, name, created_at: Date.now() })
      .onConflictDoUpdate({ target: watchlists.id, set: { name } })
      .run();
  });
}

/** Deletes the list and what is in it. The default list can't be deleted. */
export async function deleteWatchlist({ db: { db, events }, id }: { db: SqliteDb; id: string }) {
  if (id === DEFAULT_LIST_ID) throw new Error("The default list can't be deleted.");
  await events.transaction(() => {
    db.delete(watchlistItems).where(eq(watchlistItems.list_id, id)).run();
    db.delete(watchlists).where(eq(watchlists.id, id)).run();
  });
}

/** Adds the lists and titles that aren't here yet. Never changes or removes existing ones. */
export async function mergeWatchlists({ db: { db, events }, incoming }: { db: SqliteDb; incoming: WatchlistData }) {
  const { lists, added } = await events.transaction(() => insertMissing(db, incoming));
  return { lists, added, skipped: incoming.items.length - added };
}

/* ---------- reads ---------- */

/** Every list and every title in it. */
export function readWatchlists({ db }: Pick<AppDatabase, "db">): WatchlistData {
  return { lists: db.select().from(watchlists).all(), items: db.select().from(watchlistItems).all() };
}

/** The lists and what was watched, for the export file. */
export function readLibrary({ db }: Pick<AppDatabase, "db">): LibraryData {
  return {
    ...readWatchlists({ db }),
    watched_episodes: db.select().from(watchedEpisodes).all(),
    watched_movies: db.select().from(watchedMovies).all(),
    muted_titles: db.select().from(mutedTitles).all(),
  };
}

/** Adds what an export file has and this phone doesn't. */
export async function mergeLibrary({ db: { db, events }, incoming }: { db: SqliteDb; incoming: LibraryData }) {
  const result = await events.transaction(() => ({
    ...insertMissing(db, incoming),
    watched: insertMissingProgress(db, incoming),
  }));
  return { ...result, skipped: incoming.items.length - result.added };
}

/** The titles in one list, newest first. */
export function readListItems({ db }: Pick<AppDatabase, "db">, listId: string): WatchlistItem[] {
  return db
    .select()
    .from(watchlistItems)
    .where(eq(watchlistItems.list_id, listId))
    .orderBy(desc(watchlistItems.added_at))
    .all();
}

/** The copy of a title in one of the lists, if it is in any. */
export function readSavedTitle({ db, savedTitles }: SqliteDb, type: MediaType, id: number): WatchlistItem | undefined {
  const [listId] = savedTitles.getSnapshot().get(`${type}:${id}`) ?? [];
  if (listId === undefined) return undefined;
  return db.select().from(watchlistItems).where(eq(watchlistItems.key, watchlistKey(type, id, listId))).all()[0];
}

/** Counts and newest posters come from the index, so no list is read in full. */
export const LIST_SUMMARIES_SQL = `
  WITH lists AS (
    SELECT id, name, created_at FROM watchlists
    UNION ALL
    SELECT 'watchlist', 'Watchlist', 0 WHERE NOT EXISTS (SELECT 1 FROM watchlists WHERE id = 'watchlist')
  )
  SELECT id, name, created_at,
    (SELECT count(*) FROM watchlist_items i WHERE i.list_id = lists.id) AS count,
    (SELECT max(added_at) FROM watchlist_items i WHERE i.list_id = lists.id) AS last_added_at,
    (SELECT json_group_array(poster_path) FROM (
      SELECT poster_path FROM watchlist_items i WHERE i.list_id = lists.id ORDER BY added_at DESC LIMIT 3
    )) AS posters
  FROM lists
  ORDER BY coalesce(last_added_at, created_at) DESC`;

type ListSummaryRow = Omit<WatchlistSummary, "posters"> & { posters: string };

/** Every list with its count and newest posters, the one added to most recently first. */
export function readListSummaries({ db }: Pick<AppDatabase, "db">): WatchlistSummary[] {
  return db.all<ListSummaryRow>(sql.raw(LIST_SUMMARIES_SQL)).map((row) => ({
    ...row,
    posters: JSON.parse(row.posters) as (string | null)[],
  }));
}
