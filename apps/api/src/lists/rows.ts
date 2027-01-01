/** The two kinds of rows that phones sync: how they are checked, stored and merged. */
import { z } from "zod";
import type { ListItemRow, ListRow } from "../contract";
import type { Stored, Units } from "./merge";

export type JsonRow = Record<string, unknown>;

const time = z.int().nonnegative();
const imagePath = z.string().max(200).nullable();

// Generous: what is refused stays on one phone only, and its owner can't do anything about that.
const list = z.object({
  id: z.string().regex(/^[^/]{1,100}$/, "Not a list id"),
  name: z.string().min(1, "A list needs a name").max(200, "That name is too long").nullable(),
  visibility: z.enum(["private", "friends", "public"]),
  show_status: z.boolean(),
  created_at: time,
}) satisfies z.ZodType<ListRow>;

const item = z.object({
  key: z.string(),
  list_id: list.shape.id,
  media_type: z.enum(["movie", "tv"]),
  tmdb_id: z.int().positive(),
  title: z.string().max(500),
  poster_path: imagePath,
  backdrop_path: imagePath,
  release_date: z.string().max(10).nullable(),
  vote_average: z.number().nullable(),
  added_at: time,
  status: z.enum(["watching", "watched"]).nullable(),
  status_at: time.nullable(),
}) satisfies z.ZodType<ListItemRow>;

interface Collection {
  table: string;
  /** The column that phones call the key. */
  key: string;
  schema: z.ZodType<JsonRow>;
  fields: readonly string[];
  /** Columns next to the ones of the row itself. */
  extra: readonly string[];
  units: Units;
  oldest: string;
  keyOf: (row: JsonRow) => string;
}

export const COLLECTIONS = {
  lists: {
    table: "lists",
    key: "id",
    schema: list as z.ZodType<JsonRow>,
    fields: Object.keys(list.shape),
    extra: ["owner_uid", "edited", "is_deleted", "last_event", "seq"],
    units: [["name"], ["visibility"], ["show_status"]],
    oldest: "created_at",
    keyOf: (row) => row.id as string,
  },
  list_items: {
    table: "list_items",
    key: "key",
    schema: item as z.ZodType<JsonRow>,
    fields: Object.keys(item.shape),
    extra: ["owner_uid", "edited", "is_deleted", "last_event", "seq", "shared_seq"],
    units: [
      ["title"],
      ["poster_path", "backdrop_path", "release_date", "vote_average"],
      ["status", "status_at"],
    ],
    oldest: "added_at",
    keyOf: (row) => `${row.list_id}/${row.media_type}:${row.tmdb_id}`,
  },
} as const satisfies Record<string, Collection>;
export type CollectionName = keyof typeof COLLECTIONS;

export interface StoredRow extends Stored {
  /** The edit that made this version, if the phone that sent it shows exactly this. */
  lastEvent: string | null;
  seq: number;
  sharedSeq: number;
}

/** A row as D1 gives it: without booleans, and with its bookkeeping in columns of its own. */
export function fromDatabase(name: CollectionName, raw: JsonRow): StoredRow {
  const row: JsonRow = {};
  for (const field of COLLECTIONS[name].fields) row[field] = raw[field];
  if (name === "lists") row.show_status = raw.show_status === 1;
  return {
    row,
    edited: JSON.parse(raw.edited as string) as Record<string, number>,
    isDeleted: raw.is_deleted === 1,
    lastEvent: raw.last_event as string | null,
    seq: raw.seq as number,
    sharedSeq: (raw.shared_seq as number | undefined) ?? 0,
  };
}

export const toDatabase = (
  ownerUid: string,
  { row, edited, isDeleted, lastEvent, seq, sharedSeq }: StoredRow,
): JsonRow => ({
  ...row,
  owner_uid: ownerUid,
  edited: JSON.stringify(edited),
  is_deleted: isDeleted ? 1 : 0,
  last_event: lastEvent,
  seq,
  shared_seq: sharedSeq,
});
