import { openDatabaseAsync } from "expo-sqlite";
import { takeOldSettings } from "../settings/old-settings";
import { fillLibrary, migrate, openLibraryDb, readLibraryId, type LibraryDb } from "./database";

const FILE_NAME = "cinq-library.db";

async function open(): Promise<LibraryDb> {
  const sqlite = await openDatabaseAsync(FILE_NAME);
  try {
    await migrate(sqlite);
    let id = await readLibraryId(sqlite);
    if (id === null) {
      // Loaded only here: after the first start the app never needs Jazz again.
      const { readJazzLibrary, storeJazzLibrary } = await import("../from-jazz/copy");
      const old = await readJazzLibrary();
      await fillLibrary(sqlite, old.account, (tx) => storeJazzLibrary(tx, old));
      id = old.account;
    }
    const db = openLibraryDb(sqlite, id);
    await takeOldSettings(db).catch((error: unknown) => console.warn("[settings] couldn't take the old ones along", error));
    return db;
  } catch (error) {
    await sqlite.closeAsync();
    throw error;
  }
}

let opening: Promise<LibraryDb> | undefined;

/**
 * Opens the library, once, for `LibraryProvider` and for work outside React such as a background task.
 * After a failure the next call tries again.
 */
export function openLibrary(): Promise<LibraryDb> {
  opening ??= open().catch((error: unknown) => {
    opening = undefined;
    throw error;
  });
  return opening;
}
