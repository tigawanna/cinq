import { createCollection } from "@tanstack/db";
import type { LibraryDb } from "./database";
import { TABLES, type TableName, type TableRows } from "./tables";

/**
 * A table as a TanStack DB collection, for `useLiveQuery`. SQLite stays the only store: this holds what
 * is in the table, and after each write reads what that changed. Write with `db.write`, never to
 * the collection.
 */
function createTableCollection<Name extends TableName>(db: LibraryDb, table: Name) {
  type Row = TableRows[Name];
  const { key, part } = TABLES[table];
  const column = (row: Row, name: string) => (row as unknown as Record<string, string | number>)[name]!;
  const getKey = (row: Row) => key.map((name) => column(row, name)).join("/");

  return createCollection<Row, string>({
    getKey,
    startSync: true,
    // Every screen needs it, so it is never cleaned up by itself.
    gcTime: 0,
    sync: {
      rowUpdateMode: "full",
      sync: ({ begin, write, commit, markReady, fail, reportError }) => {
        /** The keys that the collection holds, per part. A table without parts is one part. */
        const held = new Map<number, Set<string>>();
        const partOf = (row: Row) => (part ? (column(row, part) as number) : 0);

        /** Puts `rows` in place of everything that the collection has of these parts. */
        const show = (rows: Row[], parts: Iterable<number>) => {
          const fresh = new Map<number, Set<string>>([...parts].map((id) => [id, new Set()]));
          begin();
          for (const row of rows) {
            const [id, rowKey] = [partOf(row), getKey(row)];
            write({ type: held.get(id)?.has(rowKey) ? "update" : "insert", value: row });
            if (!fresh.has(id)) fresh.set(id, new Set());
            fresh.get(id)!.add(rowKey);
          }
          for (const [id, keys] of fresh) {
            for (const rowKey of held.get(id) ?? []) if (!keys.has(rowKey)) write({ type: "delete", key: rowKey });
            if (keys.size > 0) held.set(id, keys);
            else held.delete(id);
          }
          commit();
        };

        const readAll = async () => show(await db.rows(table), [...held.keys()]);
        const stop = db.subscribe(async (changes) => {
          const changed = changes.get(table);
          if (!changed) return;
          try {
            if (changed === "all" || !part) await readAll();
            else {
              const ids = [...changed];
              show(await db.rows(table, `WHERE ${part} IN (SELECT value FROM json_each(?))`, [JSON.stringify(ids)]), ids);
            }
          } catch (error) {
            // It is stored, so the write itself must not fail because of this.
            console.warn(`[library] couldn't read ${table} again`, error);
            reportError(error);
          }
        });
        // Not between a write and reading what it changed.
        db.alone(readAll).then(markReady, fail);
        return stop;
      },
    },
  });
}

export const createLibraryCollections = (db: LibraryDb) => ({
  lists: createTableCollection(db, "lists"),
  list_items: createTableCollection(db, "list_items"),
  watched_episodes: createTableCollection(db, "watched_episodes"),
  watched_movies: createTableCollection(db, "watched_movies"),
  muted_titles: createTableCollection(db, "muted_titles"),
  settings: createTableCollection(db, "settings"),
  catalogue_titles: createTableCollection(db, "catalogue_titles"),
  catalogue_seasons: createTableCollection(db, "catalogue_seasons"),
});

export type LibraryCollections = ReturnType<typeof createLibraryCollections>;
