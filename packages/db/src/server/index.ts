import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The sharing server's tables on Cloudflare D1. The phones never see these: they
 * get rows of `../phone/shared-lists` through `/v1/sync`.
 *
 * `apps/api/migrations` creates them and stays written by hand, because Drizzle has no
 * `WITHOUT ROWID`. `test/server-schema.test.ts` checks that the two agree.
 */

/** Who is in which list. Decides every permission. */
export const members = sqliteTable(
  "members",
  {
    list_id: text().notNull(),
    uid: text().notNull(),
    role: text({ enum: ["owner", "editor", "viewer"] }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.list_id, table.uid] })],
);

export const invites = sqliteTable(
  "invites",
  {
    code: text().primaryKey(),
    list_id: text().notNull(),
    expires_at: integer().notNull(),
  },
  (table) => [index("invites_by_list").on(table.list_id)],
);

/** The current version of every row that is copied to phones. */
export const rows = sqliteTable(
  "rows",
  {
    collection: text().notNull(),
    key: text().notNull(),
    list_id: text().notNull(),
    payload: text({ mode: "json" }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.collection, table.key] }),
    index("rows_by_list").on(table.list_id),
  ],
);

/** What each person's phones should hold, and when that last changed. */
export const feed = sqliteTable(
  "feed",
  {
    uid: text().notNull(),
    collection: text().notNull(),
    key: text().notNull(),
    seq: integer().notNull(),
    op: text({ enum: ["put", "delete"] }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.uid, table.collection, table.key] }),
    index("feed_by_seq").on(table.uid, table.seq),
  ],
);

export const clock = sqliteTable("clock", {
  id: integer().primaryKey(),
  seq: integer().notNull(),
  database_id: text().notNull(),
});

/** Makes a repeated push harmless. */
export const receipts = sqliteTable("receipts", {
  event_id: text().primaryKey(),
  uid: text().notNull(),
  seq: integer().notNull(),
  created_at: integer().notNull(),
});

/** Never holds a row: inserting one fails, which rolls back the batch it is in. */
export const guard = sqliteTable("guard", { ok: integer() });
