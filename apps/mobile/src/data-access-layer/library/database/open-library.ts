import { openDatabaseSync } from "expo-sqlite";
import { apiGet, apiPost } from "@/data-access-layer/api/client";
import { takeOldSettings } from "../settings/old-settings";
import { createTransport } from "../sync/transport";
import { openLibraryDb, type LibraryDb } from "./database";

const FILE_NAME = "cinq-library.db";

async function open(): Promise<LibraryDb> {
  const db = await openLibraryDb({
    fileName: FILE_NAME,
    openSqlite: openDatabaseSync,
    // Our server, as whoever is signed in.
    transport: createTransport({ get: apiGet, post: apiPost }),
  });
  await takeOldSettings(db).catch((error: unknown) => console.warn("[settings] couldn't take the old ones along", error));
  return db;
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
