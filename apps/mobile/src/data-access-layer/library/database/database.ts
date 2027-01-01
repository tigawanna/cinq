import type { SQLiteBindValue, SQLiteDatabase } from "expo-sqlite";
import { decodeRow, encodeRow, MIGRATIONS, TABLES, type TableName, type TableRows } from "./tables";

export interface Reader {
  /** The rows of one table. `rest` is what follows `SELECT * FROM …`. */
  rows: <Name extends TableName>(table: Name, rest?: string, params?: SQLiteBindValue[]) => Promise<TableRows[Name][]>;
}

export interface Transaction extends Reader {
  /**
   * Adds rows, however many, in one go. What is there already stays, unless `onConflict` says
   * otherwise, such as "DO UPDATE SET name = excluded.name". Returns how many rows that changed.
   */
  insert: <Name extends TableName>(table: Name, rows: readonly TableRows[Name][], onConflict?: string) => Promise<number>;
  /** Adds rows, or puts them in place of the ones with the same key. */
  put: <Name extends TableName>(table: Name, rows: readonly TableRows[Name][]) => Promise<number>;
  /**
   * Any other write to `table`. Screens read that table again. In a table with parts, `part` is the
   * show it was about; without it the whole table is read again. Returns how many rows changed.
   */
  run: (table: TableName, sql: string, params?: SQLiteBindValue[], part?: number) => Promise<number>;
}

/** What was written: per table its parts, or `all` of it. */
export type Changes = Map<TableName, Set<number> | "all">;
type Listener = (changes: Changes) => Promise<void>;

/** What reads and writes outside React need. */
export interface LibraryDb extends Reader {
  /** Which library this is. Stays the same for as long as the lists are on this phone. */
  id: string;
  /**
   * Runs `work` in one transaction: all of it is stored, or nothing. One at a time, so never call it
   * inside `work`: that would wait forever. Resolves once screens have what changed.
   */
  write: <T>(work: (tx: Transaction) => Promise<T>) => Promise<T>;
  /** Runs `work` while nothing is being written. */
  alone: <T>(work: () => Promise<T>) => Promise<T>;
  subscribe: (listener: Listener) => () => void;
}

const reader = (sqlite: SQLiteDatabase): Reader => ({
  rows: async (table, rest = "", params = []) => {
    const raw = await sqlite.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${table} ${rest}`, params);
    return raw.map((row) => decodeRow(table, row));
  },
});

function transaction(sqlite: SQLiteDatabase, changes: Changes): Transaction {
  const changed = (table: TableName, part?: number) => {
    const known = changes.get(table);
    if (known === "all") return;
    if (TABLES[table].part === undefined || part === undefined) changes.set(table, "all");
    else if (known) known.add(part);
    else changes.set(table, new Set([part]));
  };
  const insert: Transaction["insert"] = async (table, rows, onConflict = "DO NOTHING") => {
    if (rows.length === 0) return 0;
    const { columns, part } = TABLES[table];
    // One statement for all rows. One for each would cross over to native code thousands of times.
    const { changes: count } = await sqlite.runAsync(
      `INSERT INTO ${table} (${columns.join()})
       SELECT ${columns.map((column) => `value ->> '${column}'`).join()} FROM json_each(?) WHERE true
       ON CONFLICT ${onConflict}`,
      [JSON.stringify(rows.map((row) => encodeRow(table, row)))],
    );
    if (count === 0) return 0;
    if (!part) changed(table);
    else for (const row of rows) changed(table, (row as unknown as Record<string, number>)[part]);
    return count;
  };
  return {
    ...reader(sqlite),
    insert,
    put: (table, rows) =>
      insert(table, rows, `DO UPDATE SET ${TABLES[table].columns.map((column) => `${column} = excluded.${column}`).join()}`),
    run: async (table, sql, params = [], part) => {
      const { changes: count } = await sqlite.runAsync(sql, params);
      if (count > 0) changed(table, part);
      return count;
    },
  };
}

/** Brings the tables up to date, each migration whole or not at all. */
export async function migrate(sqlite: SQLiteDatabase) {
  // So that reading doesn't wait for writing.
  await sqlite.execAsync("PRAGMA journal_mode = WAL");
  const version = (await sqlite.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0;
  for (const [index, sql] of MIGRATIONS.entries()) {
    if (index < version) continue;
    await sqlite.withExclusiveTransactionAsync(async (tx) => {
      await tx.execAsync(sql);
      await tx.execAsync(`PRAGMA user_version = ${index + 1}`);
    });
  }
}

/** Null until the library has been filled for the first time, see `open-library.ts`. */
export const readLibraryId = async (sqlite: SQLiteDatabase) =>
  (await sqlite.getFirstAsync<{ id: string }>("SELECT id FROM library"))?.id ?? null;

/** Stores the first content of a library together with its id, so a library with an id is complete. */
export const fillLibrary = (sqlite: SQLiteDatabase, id: string, fill: (tx: Transaction) => Promise<void>) =>
  sqlite.withExclusiveTransactionAsync(async (tx) => {
    await fill(transaction(tx, new Map()));
    await tx.runAsync("INSERT INTO library (id) VALUES (?)", [id]);
  });

/** A migrated database as the library uses it. Make only one for each file: it is what keeps writes apart. */
export function openLibraryDb(sqlite: SQLiteDatabase, id: string): LibraryDb {
  const listeners = new Set<Listener>();
  let last: Promise<unknown> = Promise.resolve();

  const alone = <T,>(work: () => Promise<T>): Promise<T> => {
    const done = last.then(work);
    last = done.catch(() => undefined);
    return done;
  };

  return {
    id,
    ...reader(sqlite),
    alone,
    write: <T,>(work: (tx: Transaction) => Promise<T>) =>
      alone(async () => {
        const changes: Changes = new Map();
        let result: T;
        await sqlite.withExclusiveTransactionAsync(async (tx) => {
          result = await work(transaction(tx, changes));
        });
        if (changes.size > 0) await Promise.all([...listeners].map((listener) => listener(changes)));
        return result!;
      }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
