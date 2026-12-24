import { drizzle, type ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite/driver";
import { migrate } from "drizzle-orm/expo-sqlite/migrator";
import { expoSqlite, openEventLog, type EventLog, type EventLogOptions } from "event-sourced-sqlite";
import { drizzleMigrations } from "event-sourced-sqlite/drizzle";
import { openDatabaseSync } from "expo-sqlite";

type Migrations = Parameters<typeof migrate>[1];

/** A SQLite file with ordinary tables, whose every change is also recorded for sync. */
export interface AppDatabase {
  /** Read anything with it. Write inside `events.transaction`, or call `events.announceWrites()`. */
  db: ExpoSQLiteDatabase;
  events: EventLog;
  live: LiveReads;
  /** Call after writing to tables that are not synced: `live` can't see those by itself. */
  announceTables: (tables: readonly string[]) => void;
  close: () => Promise<void>;
}

export async function openAppDatabase({
  fileName,
  migrations,
  ...options
}: { fileName: string; migrations: Migrations } & Omit<EventLogOptions, "db" | "migrate">): Promise<AppDatabase> {
  const database = openDatabaseSync(fileName);
  try {
    const db = drizzle(database);
    const events = await openEventLog({
      ...options,
      db: expoSqlite(database, openDatabaseSync),
      migrate: drizzleMigrations(migrations, (all) => migrate(db, all)),
    });
    return {
      db,
      events,
      ...createLiveReads(events),
      close: async () => {
        await events.close();
        database.closeSync();
      },
    };
  } catch (error) {
    database.closeSync();
    throw error;
  }
}

/** For `useSyncExternalStore`: `getSnapshot` reads again only after one of its tables changed. */
export interface LiveRead<T> {
  getSnapshot: () => T;
  subscribe: (listener: () => void) => () => void;
}
export type LiveReads = <T>(collections: readonly string[], read: () => T) => LiveRead<T>;

/** One commit causes one read, however many rows it changed. */
export function createLiveReads(events: Pick<EventLog, "subscribe">): Pick<AppDatabase, "live" | "announceTables"> {
  const revisions = new Map<string, number>();
  const listeners = new Map<() => void, readonly string[]>();
  const announceTables = (changed: readonly string[]) => {
    for (const name of changed) revisions.set(name, (revisions.get(name) ?? 0) + 1);
    for (const [listener, wanted] of [...listeners]) {
      if (wanted.some((name) => changed.includes(name))) listener();
    }
  };
  events.subscribe(({ collections: changed }) => announceTables([...changed.keys()]));
  const live: LiveReads = <T,>(collections: readonly string[], read: () => T) => {
    const revision = () => collections.reduce((sum, name) => sum + (revisions.get(name) ?? 0), 0);
    let current: { revision: number; value: T } | null = null;
    return {
      getSnapshot: () => {
        const now = revision();
        if (current?.revision !== now) current = { revision: now, value: read() };
        return current.value;
      },
      subscribe: (listener) => {
        const entry = () => listener();
        listeners.set(entry, collections);
        return () => void listeners.delete(entry);
      },
    };
  };
  return { live, announceTables };
}
