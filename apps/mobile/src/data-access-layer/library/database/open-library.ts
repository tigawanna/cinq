import { deleteDatabaseAsync, openDatabaseSync } from "expo-sqlite";
import { apiGet, apiPost } from "@/data-access-layer/api/client";
import { takeOldSettings } from "../settings/old-settings";
import { createTransport } from "../sync/transport";
import { openLibraryDb, type LibraryDb } from "./database";

const FILE_NAME = "cinq-library.db";

async function open({ joinsAccount }: { joinsAccount?: boolean } = {}): Promise<LibraryDb> {
  const db = await openLibraryDb({
    fileName: FILE_NAME,
    openSqlite: openDatabaseSync,
    // Our server, as whoever is signed in.
    transport: createTransport({ get: apiGet, post: apiPost }),
    joinsAccount,
  });
  await takeOldSettings(db).catch((error: unknown) => console.warn("[settings] couldn't take the old ones along", error));
  return db;
}

/**
 * What to do with lists that were synced with another account than the one that is signed in now.
 * - `join`: this account gets them too, next to what it has. None of them is shared any more.
 * - `empty`: they go, with everything else the library has except the settings. This phone starts again.
 */
export type Reopening = "join" | "empty";

async function reopen(db: LibraryDb, how: Reopening): Promise<LibraryDb> {
  const settings = await db.rows("settings");
  // They were shared with the friends of the other account, not with those of this one.
  if (how === "join") {
    await db.write((tx) =>
      tx.run("lists", "UPDATE lists SET visibility = 'private', show_status = 0 WHERE visibility <> 'private' OR show_status <> 0"),
    );
  }
  // Lets what is being written finish.
  await db.alone(() => db.close());
  if (how === "join") return open({ joinsAccount: true });
  await deleteDatabaseAsync(FILE_NAME);
  const fresh = await open();
  await fresh.write((tx) => tx.put("settings", settings));
  return fresh;
}

let opening: Promise<LibraryDb> | undefined;

const remember = (next: Promise<LibraryDb>) => {
  const attempt = next.catch((error: unknown) => {
    if (opening === attempt) opening = undefined;
    throw error;
  });
  return (opening = attempt);
};

/**
 * Opens the library, once, for `LibraryProvider` and for work outside React such as a background task.
 * After a failure the next call tries again.
 */
export const openLibrary = (): Promise<LibraryDb> => opening ?? remember(open());

/** Closes it and opens it for another account. Only for `LibraryProvider`, once no screen uses it any more. */
export const reopenLibrary = (how: Reopening): Promise<LibraryDb> =>
  remember(openLibrary().then((db) => reopen(db, how)));
