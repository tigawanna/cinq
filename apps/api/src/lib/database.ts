import type { SqlDatabaseLike, SqlStatementLike } from "./env";

/**
 * D1 has no transaction that spans a read and a write, so what was checked before a batch may no longer be
 * true. This repeats the check inside it: unless `condition` holds, the whole batch is rolled back.
 */
export const guard = (db: SqlDatabaseLike, condition: string, ...params: unknown[]) =>
  db.prepare(`INSERT INTO guard SELECT 1 WHERE NOT (${condition})`).bind(...params);

/** A guard failed, or someone else wrote the same row first. */
export const isConstraintError = (error: unknown) =>
  error instanceof Error && /constraint/i.test(error.message);

export async function first<T>(db: SqlDatabaseLike, statement: SqlStatementLike) {
  const [result] = await db.batch<T>([statement]);
  return result!.results[0];
}

/** Writes any number of rows with one statement. What is there already is replaced. */
export const putRows = (
  db: SqlDatabaseLike,
  {
    table,
    key,
    columns,
    rows,
  }: {
    table: string;
    key: readonly string[];
    columns: readonly string[];
    rows: readonly Record<string, unknown>[];
  },
) =>
  db
    .prepare(
      `INSERT INTO ${table} (${columns.join()})
       SELECT ${columns.map((column) => `value ->> '${column}'`).join()} FROM json_each(?) WHERE true
       ON CONFLICT (${key.join()}) DO UPDATE SET
         ${columns.map((column) => `${column} = excluded.${column}`).join()}`,
    )
    .bind(JSON.stringify(rows));
