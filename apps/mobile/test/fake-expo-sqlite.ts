import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue, type StatementSync } from "node:sqlite";

/** The parts of expo-sqlite that the app uses, over Node's SQLite and real files. */
export function createFakeExpoSqlite() {
  const files = { directory: "" };
  /** Set it to make every write to this table fail. */
  const failing = { table: null as string | null };

  function check(sql: string) {
    if (failing.table && new RegExp(`(insert into|delete from) "?${failing.table}"?`, "i").test(sql)) {
      throw new Error("disk full");
    }
  }

  function open(name: string, options: object = {}, folder = files.directory) {
    const path = join(folder, name);
    const sqlite = new DatabaseSync(path);
    const all = (statement: StatementSync, params: SQLInputValue[]) => statement.all(...params);
    const withTransaction = async (task: (tx: unknown) => Promise<void>) => {
      sqlite.exec("BEGIN");
      try {
        await task(api);
        sqlite.exec("COMMIT");
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    };
    const api = {
      databasePath: path,
      options,
      execSync: (sql: string) => sqlite.exec(sql),
      getAllSync: (sql: string, params: SQLInputValue[] = []) => all(sqlite.prepare(sql), params),
      closeSync: () => sqlite.close(),
      prepareSync: (sql: string) => {
        check(sql);
        const statement = sqlite.prepare(sql);
        return {
          executeSync: (params: SQLInputValue[]) => {
            if (statement.columns().length > 0) return { getAllSync: () => all(statement, params) };
            const { changes, lastInsertRowid } = statement.run(...params);
            return { changes, lastInsertRowId: Number(lastInsertRowid) };
          },
          executeForRawResultSync: (params: SQLInputValue[]) => {
            statement.setReturnArrays(true);
            const rows = all(statement, params);
            return { getAllSync: () => rows };
          },
        };
      },
      // What `event-sourced-collection` uses.
      execAsync: async (sql: string) => sqlite.exec(sql),
      getAllAsync: async (sql: string, params: SQLInputValue[] = []) => all(sqlite.prepare(sql), params),
      runAsync: async (sql: string, params: SQLInputValue[] = []) => sqlite.prepare(sql).run(...params),
      withExclusiveTransactionAsync: withTransaction,
      closeAsync: async () => sqlite.close(),
    };
    return api;
  }

  return {
    files,
    failing,
    sqlite: {
      openDatabaseSync: open,
      deleteDatabaseAsync: async (name: string) => {
        for (const suffix of ["", "-wal", "-shm"]) rmSync(join(files.directory, name + suffix), { force: true });
      },
      openDatabaseAsync: async (name: string) => open(name),
      get defaultDatabaseDirectory() {
        return files.directory;
      },
    },
    fileSystem: {
      File: class {
        constructor(readonly uri: string) {}
        get exists() {
          return existsSync(this.uri.replace("file://", ""));
        }
      },
    },
  };
}
