import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { SavedTitlesContext } from "../event-sourced/saved-titles";
import type { SqliteDb } from "./database";
import type { LiveRead } from "./open-database";
import { readListItems, readListSummaries } from "./watchlist-rows";

export const useLiveRead = <T,>({ subscribe, getSnapshot }: LiveRead<T>) => useSyncExternalStore(subscribe, getSnapshot);

/** Which lists hold each title, for `useSavedIn`. */
export function SqliteSavedTitlesProvider({ db, children }: { db: SqliteDb; children: ReactNode }) {
  const saved = useSyncExternalStore(db.savedTitles.subscribe, db.savedTitles.getSnapshot);
  return <SavedTitlesContext value={saved}>{children}</SavedTitlesContext>;
}

/** Every list with its count and newest posters, the one added to most recently first. */
export function useSqliteWatchlists(db: SqliteDb) {
  const summaries = useMemo(() => db.live(["watchlists", "watchlist_items"], () => readListSummaries(db)), [db]);
  // SQLite answers before the first render, so there is nothing to wait for.
  return { lists: useLiveRead(summaries), isLoading: false };
}

/** The titles in one list, newest first. */
export function useSqliteWatchlistItems({ db, listId }: { db: SqliteDb; listId: string }) {
  const items = useMemo(() => db.live(["watchlist_items"], () => readListItems(db, listId)), [db, listId]);
  return { items: useLiveRead(items), isLoading: false };
}
