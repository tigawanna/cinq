import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Lists shared with others, as every member's phone holds them: one file per
 * account. The export names are the collection names that `/v1/sync` uses.
 *
 * There are no foreign keys. The server is what keeps the tables consistent, and it
 * may send a title before its list.
 */

/** Written by the owner. */
export const lists = sqliteTable("lists", {
  id: text().primaryKey(),
  name: text().notNull(),
  owner_uid: text().notNull(),
  created_at: integer().notNull(),
});

/** Written by the server only. */
export const members = sqliteTable(
  "members",
  {
    /** `${list_id}/${uid}` */
    key: text().primaryKey(),
    list_id: text().notNull(),
    uid: text().notNull(),
    name: text().notNull(),
    role: text({ enum: ["owner", "editor"] }).notNull(),
  },
  (table) => [index("members_by_list").on(table.list_id)],
);

/** Added or removed, never edited. */
export const items = sqliteTable(
  "items",
  {
    /** `${list_id}/${media_type}:${id}` */
    key: text().primaryKey(),
    list_id: text().notNull(),
    id: integer().notNull(),
    media_type: text({ enum: ["movie", "tv"] }).notNull(),
    title: text().notNull(),
    poster_path: text(),
    backdrop_path: text(),
    release_date: text(),
    vote_average: real(),
    added_at: integer().notNull(),
    added_by: text().notNull(),
  },
  (table) => [index("items_by_list").on(table.list_id, table.added_at)],
);

/** What one person thinks of one title in one list. */
export const marks = sqliteTable(
  "marks",
  {
    /** `${list_id}/${media_type}:${id}/${uid}` */
    key: text().primaryKey(),
    list_id: text().notNull(),
    id: integer().notNull(),
    media_type: text({ enum: ["movie", "tv"] }).notNull(),
    uid: text().notNull(),
    watched_at: integer(),
    /** 1 to 5. */
    rating: integer(),
  },
  (table) => [index("marks_by_list").on(table.list_id)],
);
