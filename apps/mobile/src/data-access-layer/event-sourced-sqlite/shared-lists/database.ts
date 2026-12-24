import * as tables from "@cinq/db/phone/shared-lists";
import migrations from "@cinq/db/phone/shared-lists/migrations";
import { syncedTables } from "event-sourced-sqlite/drizzle";
import { openAppDatabase, type AppDatabase } from "../open-database";
import { createSharedListsTransport, type SyncApi } from "./transport";

/** Who is signed in. Every account has a file of its own. */
export interface SyncSession {
  uid: string;
  /** Default: the Cinq API as the signed-in user. */
  api?: SyncApi;
}

export interface SharedLists extends AppDatabase {
  uid: string;
}

const opened = new Map<string, { users: number; lists: Promise<SharedLists> }>();

async function open({ uid, api }: SyncSession): Promise<SharedLists> {
  const database = await openAppDatabase({
    // Firebase ids are letters and digits; anything else must not become a path.
    fileName: `cinq-shared-${uid.replace(/[^\w-]/g, "_")}.sqlite`,
    migrations,
    tables: syncedTables(tables),
    sync: createSharedListsTransport(api),
    // The API takes 16 transactions per push.
    pushBatchSize: 10,
  });
  return { ...database, uid };
}

/**
 * Opens an account's shared lists. The app and the background task share one while both run.
 * Call `release` when done; the last one closes the file.
 */
export async function acquireSharedLists(session: SyncSession) {
  const entry = opened.get(session.uid) ?? { users: 0, lists: open(session) };
  opened.set(session.uid, entry);
  entry.users += 1;

  let released = false;
  const release = async () => {
    if (released) return;
    released = true;
    entry.users -= 1;
    if (entry.users > 0) return;
    if (opened.get(session.uid) === entry) opened.delete(session.uid);
    const lists = await entry.lists.catch(() => null);
    await lists?.close();
  };
  try {
    return { lists: await entry.lists, release };
  } catch (error) {
    await release();
    throw error;
  }
}
