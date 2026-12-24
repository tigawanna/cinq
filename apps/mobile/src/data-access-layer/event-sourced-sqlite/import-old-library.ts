import { deviceState } from "@cinq/db/phone/private-lists";
import { eq } from "drizzle-orm";
import { File } from "expo-file-system";
import { defaultDatabaseDirectory, openDatabaseSync, type SQLiteDatabase } from "expo-sqlite";
import { createDbHandle } from "../event-sourced/collection";
import type { Watchlist, WatchlistData, WatchlistItem } from "../event-sourced/rows/watchlist-rows";
import type { AppDatabase } from "./open-database";
import { insertMissing } from "./insert-missing";

const IMPORTED = "old_library_imported";

const toUri = (path: string) => (path.startsWith("file://") ? path : `file://${path}`);

/** The JSON rows of one collection, or null if the file doesn't have it. */
function readOldRows<Row>(database: SQLiteDatabase, collectionId: string): Row[] | null {
  const [collection] = database.getAllSync<{ table_name: string }>(
    "SELECT table_name FROM collection_registry WHERE collection_id = ?",
    [collectionId],
  );
  if (!collection) return null;
  const rows = database.getAllSync<{ value: string }>(`SELECT value FROM "${collection.table_name}"`);
  return rows.map((row) => JSON.parse(row.value) as Row);
}

/** Reads the tables themselves: opening 2,000 titles with the old library takes 20 seconds on a phone. */
function readOldTables(oldFile: string): WatchlistData | null {
  const database = openDatabaseSync(oldFile);
  try {
    const registry = database.getAllSync("SELECT 1 FROM sqlite_master WHERE name = 'collection_registry'");
    if (registry.length === 0) return null;
    const lists = readOldRows<Watchlist>(database, "watchlists");
    const items = readOldRows<WatchlistItem>(database, "watchlist_items");
    return lists && items ? { lists, items } : null;
  } finally {
    database.closeSync();
  }
}

async function readWithOldLibrary(oldFile: string): Promise<WatchlistData> {
  const library = createDbHandle(oldFile);
  await library.ensureDb();
  const { watchlists, watchlist_items } = library.db.collections;
  const old = { lists: watchlists.toArray, items: watchlist_items.toArray };
  await library.close();
  return old;
}

/**
 * Copies the lists from the file that `event-sourced-collection` kept, once. That
 * file is only read and stays where it is. If this fails, nothing was copied and
 * the next start tries again.
 */
export const importOldLibrary = (oldFile: string) => async ({ db, events }: Pick<AppDatabase, "db" | "events">) => {
  const [done] = db.select().from(deviceState).where(eq(deviceState.key, IMPORTED)).all();
  if (done) return;
  let old: WatchlistData = { lists: [], items: [] };
  if (new File(toUri(`${defaultDatabaseDirectory}/${oldFile}`)).exists) {
    old = readOldTables(oldFile) ?? (await readWithOldLibrary(oldFile));
  }
  await events.transaction(() => {
    insertMissing(db, old);
    db.insert(deviceState).values({ key: IMPORTED, value: String(Date.now()) }).run();
  });
};
