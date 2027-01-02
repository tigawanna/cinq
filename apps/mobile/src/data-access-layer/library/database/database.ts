import { expoSqlite, openEventLog, type EventLog, type SyncTransport } from "event-sourced-sqlite";
import type { openDatabaseSync, SQLiteBindValue, SQLiteDatabase } from "expo-sqlite";
import { PUSH_BATCH } from "../sync/transport";
import { decodeRow, encodeRow, MIGRATIONS, SYNCED, TABLES, type TableName, type TableRows } from "./tables";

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
  /**
   * Records every change to the lists, whoever makes it, until our server has it. To sync, call `syncLists` instead
   * of `events.sync`. Never inside `write`.
   */
  events: EventLog;
  close: () => Promise<void>;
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
async function migrate(sqlite: SQLiteDatabase) {
  const version = (await sqlite.getFirstAsync<{ user_version: number }>("PRAGMA user_version"))?.user_version ?? 0;
  for (const [index, sql] of MIGRATIONS.entries()) {
    if (index < version) continue;
    await sqlite.withExclusiveTransactionAsync(async (tx) => {
      await tx.execAsync(sql);
      await tx.execAsync(`PRAGMA user_version = ${index + 1}`);
    });
  }
}

/** How long a write waits while a sync is storing what it got. */
const BUSY_TIMEOUT_MS = 10_000;

/**
 * Opens the library in this file. Open each file only once: it is what keeps writes apart.
 *
 * There are three connections to the file. One reads, one writes, and the event log has its own. So what isn't
 * committed is never on screen, and a write never becomes part of a sync.
 */
export async function openLibraryDb({
  fileName,
  openSqlite,
  transport,
  joinsAccount = false,
}: {
  fileName: string;
  /** `openDatabaseSync` of expo-sqlite. */
  openSqlite: typeof openDatabaseSync;
  transport: SyncTransport;
  /**
   * Gives these lists to whoever is signed in, although they were synced with another account. Without it
   * a sync with another account fails before anything is sent.
   */
  joinsAccount?: boolean;
}): Promise<LibraryDb> {
  const sqlite = openSqlite(fileName);
  const opened: { close: () => Promise<void> }[] = [{ close: () => sqlite.closeAsync() }];
  const close = async () => {
    for (const connection of opened.toReversed()) await connection.close();
  };
  try {
    const events = await openEventLog({
      db: expoSqlite(sqlite, openSqlite),
      // Its triggers are taken off meanwhile: what a migration does, every phone does for itself.
      migrate: { version: String(MIGRATIONS.length), run: () => migrate(sqlite) },
      tables: SYNCED,
      sync: transport,
      pushBatchSize: PUSH_BATCH,
      // So that the server can tell what was changed, and two phones can change different things of one list.
      sendPrevious: true,
      // So that it knows an edit was made on its newest version, and the clock of this phone doesn't matter then.
      conflictDetection: true,
      backendMismatch: joinsAccount ? "resetCursor" : "fail",
    });
    opened.push(events);
    const writer = openSqlite(fileName, { useNewConnection: true });
    opened.push({ close: () => writer.closeAsync() });
    await writer.execAsync(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    const library = await sqlite.getFirstAsync<{ id: string }>("SELECT id FROM library");
    return { ...createLibraryDb({ sqlite, writer, events }), id: library!.id, events, close };
  } catch (error) {
    await close();
    throw error;
  }
}

function createLibraryDb({ sqlite, writer, events }: { sqlite: SQLiteDatabase; writer: SQLiteDatabase; events: EventLog }) {
  const listeners = new Set<Listener>();
  const announce = (changes: Changes) => Promise.all([...listeners].map((listener) => listener(changes)));
  let last: Promise<unknown> = Promise.resolve();

  const alone = <T,>(work: () => Promise<T>): Promise<T> => {
    const done = last.then(work);
    last = done.catch(() => undefined);
    return done;
  };

  // What a sync brought from your other phones. In the queue, so that screens never go back to an older read.
  events.subscribe(({ collections }) =>
    alone(async () => void (await announce(new Map([...collections.keys()].map((name) => [name as TableName, "all"]))))),
  );

  return {
    ...reader(sqlite),
    alone,
    write: <T,>(work: (tx: Transaction) => Promise<T>) =>
      alone(async () => {
        const changes: Changes = new Map();
        let result: T;
        // Immediate: a transaction that only finds out halfway that someone else is writing has to fail.
        await writer.execAsync("BEGIN IMMEDIATE");
        try {
          result = await work(transaction(writer, changes));
          await writer.execAsync("COMMIT");
        } catch (error) {
          // SQLite may have rolled back by itself. The first error is the one that matters.
          await writer.execAsync("ROLLBACK").catch(() => undefined);
          throw error;
        }
        if (changes.size > 0) await announce(changes);
        return result;
      }),
    subscribe: (listener: Listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
