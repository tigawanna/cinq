import {
  deviceState,
  mutedTitles,
  watchedEpisodes,
  watchedMovies,
  watchlistItems,
  watchlists,
} from "@cinq/db/phone/private-lists";
import migrations from "@cinq/db/phone/private-lists/migrations";
import { syncedTables } from "event-sourced-sqlite/drizzle";
import { importOldLibrary } from "./import-old-library";
import { openAppDatabase, type AppDatabase } from "./open-database";
import { loadSavedTitles, type SavedTitles } from "./saved-titles-store";

/**
 * The private lists of this phone, what was watched, and a cache of TMDB's dates. The tables are in `packages/db/src/phone/private-lists.ts`
 * and are read with plain Drizzle queries.
 *
 * No `sync` is configured, so nothing leaves the phone. Changes are recorded all
 * the same, so sync can be added without losing history.
 */
export interface SqliteDb extends AppDatabase {
  savedTitles: SavedTitles;
}

async function openDatabase(fileName: string, prepare?: (database: AppDatabase) => Promise<void>): Promise<SqliteDb> {
  const database = await openAppDatabase({
    fileName,
    migrations,
    tables: syncedTables({
      watchlists,
      watchlist_items: watchlistItems,
      watched_episodes: watchedEpisodes,
      watched_movies: watchedMovies,
      muted_titles: mutedTitles,
    }),
  });
  try {
    await prepare?.(database);
    return { ...database, savedTitles: loadSavedTitles(database) };
  } catch (error) {
    await database.close();
    throw error;
  }
}

/** Opens the file once, however many callers ask. */
export function createSqliteDbHandle(fileName: string, prepare?: (database: AppDatabase) => Promise<void>) {
  let opened: Promise<SqliteDb> | null = null;
  return {
    ensureDb(): Promise<SqliteDb> {
      opened ??= openDatabase(fileName, prepare).catch((error: unknown) => {
        opened = null;
        throw error;
      });
      return opened;
    },
    async close() {
      const closing = opened;
      opened = null;
      if (!closing) return;
      const { savedTitles, close } = await closing;
      savedTitles.stop();
      await close();
    },
  };
}

/** The app's own lists. The benchmark opens other files. */
export const listsDb = createSqliteDbHandle("cinq-lists.sqlite", importOldLibrary("cinq.sqlite"));

export { deviceState, watchlistItems, watchlists };
