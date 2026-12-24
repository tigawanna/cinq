import { createCollection } from "@tanstack/db";
import {
  createExpoSQLitePersistence,
  persistedCollectionOptions,
} from "@tanstack/expo-db-sqlite-persistence";
import {
  createEventSourcedDBHandle,
  defineCollections,
  type EventSourcedDB,
} from "event-sourced-collection";
import { openDatabaseAsync } from "expo-sqlite";
import type { Watchlist, WatchlistItem } from "./rows/watchlist-rows";

/**
 * The device's own database (SQLite). Every change is also recorded as an
 * event, so sync between devices can be added later without losing history.
 *
 * Only `provider.tsx` calls `ensureDb()`. Everything else runs below the
 * provider and gets the open database from `useEventSourcedDb()`.
 *
 * No `sync` is configured, so nothing leaves the phone. Don't mark a
 * collection `localOnly`: that would stop its events from being recorded.
 */
const appCollections = defineCollections({
  watchlists: {
    getKey: (list: Watchlist) => list.id,
  },
  watchlist_items: {
    getKey: (item: WatchlistItem) => item.key,
    indexes: [{ select: (item: WatchlistItem) => item.list_id, name: "by-list" }],
  },
});

export type AppDb = EventSourcedDB<typeof appCollections>;

/** A database in its own file. The app has one; the benchmark uses another. */
export const createDbHandle = (fileName: string) =>
  createEventSourcedDBHandle({
    setup: async () => {
      const database = await openDatabaseAsync(fileName);
      // Each change is several small commits (row + event); WAL makes those cheap.
      await database.execAsync("PRAGMA journal_mode = WAL");
      return {
        persistence: createExpoSQLitePersistence({ database }),
        createCollection,
        persistedCollectionOptions,
        collections: appCollections,
        close: () => database.closeAsync(),
      };
    },
  });

export const { ensureDb, db, close } = createDbHandle("cinq.sqlite");
