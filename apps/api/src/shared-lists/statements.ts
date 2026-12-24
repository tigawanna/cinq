/** SQL shared by syncing and membership. Nothing here runs by itself: see `database.batch`. */
import type { SqlDatabaseLike, SqlStatementLike } from "../lib/env";

export interface Change {
  collection: string;
  key: string;
  listId: string;
  /** The new row, or null to delete it. */
  row: object | null;
}

export const bumpClock = (db: SqlDatabaseLike, by: number) =>
  db.prepare("UPDATE clock SET seq = seq + ? RETURNING seq").bind(by);

/**
 * Stores changes and points every member's feed at them. Three statements however
 * many changes there are. The clock must have been bumped already: the last change
 * takes its position, unless `behind` says how far below it each one lies.
 */
export function replicate(
  db: SqlDatabaseLike,
  changes: Change[],
  behind = changes.map((_, index) => changes.length - 1 - index),
): SqlStatementLike[] {
  const input = JSON.stringify(
    changes.map(({ collection, key, listId, row }, index) => [
      collection,
      key,
      listId,
      row === null ? null : JSON.stringify(row),
      behind[index],
    ]),
  );
  return [
    db
      .prepare(
        `INSERT INTO rows
         SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3 FROM json_each(?)
         WHERE value ->> 3 IS NOT NULL
         ON CONFLICT DO UPDATE SET payload = excluded.payload`,
      )
      .bind(input),
    db
      .prepare(
        `DELETE FROM rows WHERE (collection, key) IN (
           SELECT value ->> 0, value ->> 1 FROM json_each(?) WHERE value ->> 3 IS NULL)`,
      )
      .bind(input),
    db
      .prepare(
        `INSERT INTO feed
         SELECT m.uid, c.value ->> 0, c.value ->> 1, (SELECT seq FROM clock) - (c.value ->> 4),
           CASE WHEN c.value ->> 3 IS NULL THEN 'delete' ELSE 'put' END
         FROM json_each(?) c CROSS JOIN members m ON m.list_id = c.value ->> 2
         WHERE true
         ON CONFLICT DO UPDATE SET seq = excluded.seq, op = excluded.op`,
      )
      .bind(input),
  ];
}

/**
 * Puts every row of a list into feeds at new positions: one member's, or everyone's.
 * Someone who joins late then gets the whole list however far their phone already
 * is, and someone who is removed has it all deleted.
 */
export function resendList(
  db: SqlDatabaseLike,
  { listId, uid, op }: { listId: string; uid?: string; op: "put" | "delete" },
): SqlStatementLike[] {
  return [
    db
      .prepare("UPDATE clock SET seq = seq + (SELECT count(*) FROM rows WHERE list_id = ?)")
      .bind(listId),
    db
      .prepare(
        `INSERT INTO feed
         SELECT m.uid, r.collection, r.key, r.seq, ?2 FROM members m CROSS JOIN (
           SELECT collection, key,
             (SELECT seq FROM clock) - row_number() OVER (ORDER BY collection, key) + 1 AS seq
           FROM rows WHERE list_id = ?1) r
         WHERE m.list_id = ?1 AND (?3 IS NULL OR m.uid = ?3)
         ON CONFLICT DO UPDATE SET seq = excluded.seq, op = excluded.op`,
      )
      .bind(listId, op, uid ?? null),
  ];
}

/**
 * D1 has no transaction that spans a read and a write, so what was checked before
 * a batch may no longer be true. This repeats the check inside it: unless
 * `condition` holds, the whole batch is rolled back.
 */
export const guard = (db: SqlDatabaseLike, condition: string, ...params: unknown[]) =>
  db.prepare(`INSERT INTO guard SELECT 1 WHERE NOT (${condition})`).bind(...params);

/** A guard failed, or someone else wrote the same row first. */
export const isConstraintError = (error: unknown) =>
  error instanceof Error && /constraint/i.test(error.message);
