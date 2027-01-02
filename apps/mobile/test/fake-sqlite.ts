import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { SyncTransport } from "event-sourced-sqlite";
import type { openDatabaseSync, SQLiteDatabase } from "expo-sqlite";
import { openLibraryDb } from "@/data-access-layer/library/database/database";

/** The parts of expo-sqlite that the app uses, over Node's SQLite and real files in `folder`. */
export function fakeExpoSqlite(folder: string): typeof openDatabaseSync {
  function open(name: string, options: object = {}, directory = folder): SQLiteDatabase {
    const path = join(directory, name);
    const sqlite = new DatabaseSync(path);
    // The tests don't pull the plug.
    sqlite.exec("PRAGMA synchronous = OFF");
    const all = (sql: string, params: SQLInputValue[] = []) => sqlite.prepare(sql).all(...params).map((row) => ({ ...row }));
    const api = {
      databasePath: path,
      options,
      execAsync: async (sql: string) => sqlite.exec(sql),
      getAllSync: all,
      getAllAsync: async (sql: string, params?: SQLInputValue[]) => all(sql, params),
      getFirstAsync: async (sql: string, params: SQLInputValue[] = []) => sqlite.prepare(sql).get(...params) ?? null,
      runAsync: async (sql: string, params: SQLInputValue[] = []) => sqlite.prepare(sql).run(...params),
      // On a connection of its own, as in expo-sqlite: what isn't committed can't be read outside it.
      withExclusiveTransactionAsync: async (task: (tx: SQLiteDatabase) => Promise<void>) => {
        const tx = open(name, options, directory);
        try {
          await tx.execAsync("BEGIN");
          await task(tx);
          await tx.execAsync("COMMIT");
        } catch (error) {
          await tx.execAsync("ROLLBACK").catch(() => undefined);
          throw error;
        } finally {
          await tx.closeAsync();
        }
      },
      closeSync: () => sqlite.close(),
      closeAsync: async () => sqlite.close(),
    };
    return api as unknown as SQLiteDatabase;
  }
  return open as unknown as typeof openDatabaseSync;
}

const noServer: SyncTransport = {
  push: () => Promise.reject(new TypeError("Network request failed")),
  pull: () => Promise.reject(new TypeError("Network request failed")),
};

/** An empty library, as on a phone that was just set up. */
export async function openPhone(transport = noServer) {
  const folder = mkdtempSync(join(tmpdir(), "cinq-"));
  const openSqlite = fakeExpoSqlite(folder);
  const open = (options?: { joinsAccount: boolean }) =>
    openLibraryDb({ fileName: "library.db", openSqlite, transport, ...options });
  const phone = {
    db: await open(),
    /** Looks at the file past the app. */
    sqlite: openSqlite("library.db"),
    /** Closes the app and opens it again. */
    restart: async (options?: { joinsAccount: boolean }) => {
      await phone.db.close();
      phone.db = await open(options);
    },
    close: async () => {
      await phone.db.close();
      await phone.sqlite.closeAsync();
      rmSync(folder, { recursive: true, force: true });
    },
  };
  return phone;
}

export type Phone = Awaited<ReturnType<typeof openPhone>>;
