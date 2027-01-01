import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { SQLiteDatabase } from "expo-sqlite";
import { fillLibrary, migrate, openLibraryDb } from "@/data-access-layer/library/database/database";

/** The parts of expo-sqlite that the app uses, over Node's SQLite and a real file. */
export function openFakeSqlite(path: string): SQLiteDatabase {
  const sqlite = new DatabaseSync(path);
  // The tests don't pull the plug.
  sqlite.exec("PRAGMA synchronous = OFF");
  const api = {
    databasePath: path,
    execAsync: async (sql: string) => sqlite.exec(sql),
    getAllAsync: async (sql: string, params: SQLInputValue[] = []) =>
      sqlite.prepare(sql).all(...params).map((row) => ({ ...row })),
    getFirstAsync: async (sql: string, params: SQLInputValue[] = []) => sqlite.prepare(sql).get(...params) ?? null,
    runAsync: async (sql: string, params: SQLInputValue[] = []) => sqlite.prepare(sql).run(...params),
    // On a connection of its own, as in expo-sqlite: what isn't committed can't be read outside it.
    withExclusiveTransactionAsync: async (task: (tx: SQLiteDatabase) => Promise<void>) => {
      const tx = openFakeSqlite(path);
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
    closeAsync: async () => sqlite.close(),
  };
  return api as unknown as SQLiteDatabase;
}

/** A folder for database files, gone after `remove`. */
export function temporaryFolder() {
  const folder = mkdtempSync(join(tmpdir(), "cinq-"));
  return { folder, remove: () => rmSync(folder, { recursive: true, force: true }) };
}

/** An empty library, as on a phone that was just set up. */
export async function openPhone() {
  const { folder, remove } = temporaryFolder();
  const sqlite = openFakeSqlite(join(folder, "library.db"));
  await migrate(sqlite);
  const id = crypto.randomUUID();
  await fillLibrary(sqlite, id, async () => undefined);
  const close = async () => {
    await sqlite.closeAsync();
    remove();
  };
  return { db: openLibraryDb(sqlite, id), sqlite, close };
}

export type Phone = Awaited<ReturnType<typeof openPhone>>;
