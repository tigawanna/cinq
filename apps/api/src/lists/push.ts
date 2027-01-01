/** Takes in what a phone changed in its owner's lists. */
import type { z } from "zod";
import type { pushedEvent } from "../schemas/lists";
import type { AuthUser, SqlDatabaseLike, SqlStatementLike } from "../lib/env";
import { guard, isConstraintError, putRows } from "../lib/database";
import { ApiError } from "../lib/errors";
import { merge } from "./merge";
import {
  COLLECTIONS,
  fromDatabase,
  toDatabase,
  type CollectionName,
  type JsonRow,
  type StoredRow,
} from "./rows";

export type PushedEvent = z.infer<typeof pushedEvent>;

export interface PushAnswer {
  /** Which library this is. A phone that belongs to another one stops. */
  backendId: string;
  confirmed: { eventId: string; globalSeq: number }[];
  /** These stay on that phone only: it doesn't send them again. */
  failed: { eventId: string; code: string; message: string; retryable: false }[];
}

/** How often to look again when another phone of the same person was faster. */
const MAX_TRIES = 4;

export const displayName = (user: AuthUser) => user.name?.trim().slice(0, 60) || "Someone";

const listIdOf = ({ collectionId, key }: PushedEvent) =>
  collectionId === "lists" ? key : key.slice(0, key.indexOf("/"));

interface Known {
  /** Null: we have nothing of them yet. */
  user: { seq: number; library_id: string } | null;
  rows: Record<CollectionName, Map<string, StoredRow>>;
  /** Titles in each of the lists, for changes that touch all of them. */
  counts: Map<string, { live: number; withStatus: number }>;
}

/** Everything needed to judge these events, as it was at one moment. */
async function lookUp(
  db: SqlDatabaseLike,
  uid: string,
  events: readonly PushedEvent[],
): Promise<Known> {
  const listIds = JSON.stringify([...new Set(events.map(listIdOf))]);
  const changedLists = JSON.stringify(
    events
      .filter(({ collectionId, type }) => collectionId === "lists" && type !== "insert")
      .map(({ key }) => key),
  );
  const itemKeys = JSON.stringify(
    events.filter(({ collectionId }) => collectionId === "list_items").map(({ key }) => key),
  );
  const [user, lists, items, counts] = await db.batch<JsonRow>([
    db.prepare("SELECT seq, library_id FROM users WHERE uid = ?").bind(uid),
    db
      .prepare(
        "SELECT l.* FROM json_each(?) k CROSS JOIN lists l ON l.owner_uid = ? AND l.id = k.value",
      )
      .bind(listIds, uid),
    db
      .prepare(
        "SELECT i.* FROM json_each(?) k CROSS JOIN list_items i ON i.owner_uid = ? AND i.key = k.value",
      )
      .bind(itemKeys, uid),
    db
      .prepare(
        `SELECT i.list_id, count(*) AS live, count(i.status) AS with_status
         FROM json_each(?) k CROSS JOIN list_items i ON i.owner_uid = ? AND i.list_id = k.value
         WHERE NOT i.is_deleted GROUP BY i.list_id`,
      )
      .bind(changedLists, uid),
  ]);
  return {
    user: (user!.results[0] as { seq: number; library_id: string } | undefined) ?? null,
    rows: {
      lists: new Map(lists!.results.map((raw) => [raw.id as string, fromDatabase("lists", raw)])),
      list_items: new Map(
        items!.results.map((raw) => [raw.key as string, fromDatabase("list_items", raw)]),
      ),
    },
    counts: new Map(
      counts!.results.map((raw) => [
        raw.list_id as string,
        { live: raw.live as number, withStatus: raw.with_status as number },
      ]),
    ),
  };
}

/** What was sent can't be stored. The message reaches the person. */
class Refused extends Error {}

function readPayload({ collectionId, type, key, payload }: PushedEvent): JsonRow {
  const collection = COLLECTIONS[collectionId as CollectionName];
  if (!collection) throw new Refused(`There is no "${collectionId}" here`);
  if (type === "delete") return {};
  const parsed = collection.schema.safeParse(payload);
  if (!parsed.success) throw new Refused(parsed.error.issues[0]?.message ?? "Invalid row");
  if (collection.keyOf(parsed.data) !== key) throw new Refused("Wrong key");
  return parsed.data;
}

/** One try. Null: another phone wrote in between, so everything has to be looked up again. */
async function tryPush(
  db: SqlDatabaseLike,
  user: AuthUser,
  events: readonly PushedEvent[],
): Promise<PushAnswer | null> {
  const { uid } = user;
  const known = await lookUp(db, uid, events);
  const now = Date.now();
  const answer: PushAnswer = {
    backendId: known.user?.library_id ?? crypto.randomUUID(),
    confirmed: [],
    failed: [],
  };
  const changed = { lists: new Map<string, StoredRow>(), list_items: new Map<string, StoredRow>() };
  /** For all titles of a list at once. After the rows themselves. */
  const sweeps: SqlStatementLike[] = [];
  /** Lists that got or lost a title. */
  const recount = new Set<string>();
  let seq = known.user?.seq ?? 0;
  const remember = (row: StoredRow, name: CollectionName) => {
    const key = row.row[COLLECTIONS[name].key] as string;
    known.rows[name].set(key, row);
    changed[name].set(key, row);
  };

  for (const event of events) {
    const { eventId, type, key } = event;
    const name = event.collectionId as CollectionName;
    let payload: JsonRow;
    try {
      payload = readPayload(event);
      if (name === "list_items" && !known.rows.lists.has(listIdOf(event)) && type !== "delete") {
        throw new Refused("The list of this title never arrived");
      }
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      answer.failed.push({ eventId, code: "INVALID", message: error.message, retryable: false });
      continue;
    }

    const before = known.rows[name].get(key);
    const list = known.rows.lists.get(listIdOf(event));
    const edit = {
      type,
      payload,
      previous: event.previous ?? null,
      time: Math.min(event.timestamp, now),
      // The version is the edit, for the phone that made it, and our number for the others.
      knowsNewest:
        before !== undefined &&
        (event.baseVersion === versionOf(before.seq) ||
          (before.lastEvent !== null && event.baseVersion === before.lastEvent)),
    };
    let merged = merge(before, edit, COLLECTIONS[name]);
    if (name === "list_items" && list?.isDeleted && merged && !merged.stored.isDeleted) {
      // Added on one phone while another deleted the list. The list stays deleted.
      merged = {
        stored: { ...merged.stored, isDeleted: true },
        hasChanged: true,
        isOnPhone: false,
      };
    }
    if (!merged) {
      answer.confirmed.push({ eventId, globalSeq: seq });
      continue;
    }
    if (merged.isOnPhone && !merged.hasChanged) {
      // Sent before, and only our answer got lost. Or both phones did the same.
      answer.confirmed.push({ eventId, globalSeq: before!.seq });
      if (JSON.stringify(merged.stored.edited) !== JSON.stringify(before!.edited)) {
        remember({ ...before!, edited: merged.stored.edited }, name);
      }
      continue;
    }
    // When the phone shows something else than what we have now, the row gets a higher number than its
    // confirmation. Its next pull then replaces what it shows.
    seq += 1;
    answer.confirmed.push({ eventId, globalSeq: seq });
    if (!merged.isOnPhone) seq += 1;

    const after: StoredRow = {
      ...merged.stored,
      lastEvent: merged.isOnPhone ? eventId : null,
      seq,
      sharedSeq: before?.sharedSeq ?? 0,
    };
    if (name === "list_items" && isSeenByOthers(before, after, list)) after.sharedSeq = seq;
    remember(after, name);
    if (!before || before.isDeleted !== after.isDeleted) recount.add(listIdOf(event));

    if (name === "lists" && before) {
      const { live, withStatus } = known.counts.get(key) ?? { live: 0, withStatus: 0 };
      // Titles of this same push are written after the sweep, from our copy. So the copy has to change too,
      // also for titles whose turn is still to come.
      const inPush = [...known.rows.list_items.values()].filter(
        (item) => item.row.list_id === key && !item.isDeleted,
      );
      if (after.isDeleted && !before.isDeleted) {
        sweeps.push(deleteItems(db, { uid, listId: key, seq, time: after.edited.exists! }));
        seq += live;
        for (const item of inPush) {
          seq += 1;
          remember(
            { ...item, isDeleted: true, lastEvent: null, seq, sharedSeq: seq },
            "list_items",
          );
        }
      } else if (after.row.show_status !== before.row.show_status) {
        // Friends have to get, or forget, every status.
        sweeps.push(showAgain(db, { uid, listId: key, seq }));
        seq += withStatus;
        for (const item of inPush.filter(({ row }) => row.status !== null)) {
          seq += 1;
          remember({ ...item, sharedSeq: seq }, "list_items");
        }
      }
    }
  }

  if (changed.lists.size + changed.list_items.size === 0) return answer;
  const put = (name: CollectionName) => {
    const { table, key, fields, extra } = COLLECTIONS[name];
    const rows = [...changed[name].values()].map((row) => toDatabase(uid, row));
    return rows.length === 0
      ? []
      : [putRows(db, { table, key: ["owner_uid", key], columns: [...fields, ...extra], rows })];
  };
  try {
    await db.batch([
      ...(known.user
        ? [
            guard(
              db,
              "EXISTS (SELECT 1 FROM users WHERE uid = ? AND seq = ?)",
              uid,
              known.user.seq,
            ),
            db
              .prepare("UPDATE users SET seq = ?, name = ? WHERE uid = ?")
              .bind(seq, displayName(user), uid),
          ]
        : [
            db
              .prepare("INSERT INTO users VALUES (?, ?, ?, ?)")
              .bind(uid, displayName(user), answer.backendId, seq),
          ]),
      // First, so that a title in this same push is not swept along.
      ...put("lists"),
      ...sweeps,
      ...put("list_items"),
      ...(recount.size > 0 ? [countItems(db, uid, [...recount])] : []),
    ]);
    return answer;
  } catch (error) {
    if (!isConstraintError(error)) throw error;
    return null;
  }
}

export const versionOf = (seq: number) => `seq:${seq}`;

/** Ticking is nobody's business when the list doesn't show it. Not even that something changed. */
function isSeenByOthers(
  before: StoredRow | undefined,
  after: StoredRow,
  list: StoredRow | undefined,
) {
  if (!before || before.isDeleted !== after.isDeleted) return true;
  const shown = COLLECTIONS.list_items.fields.filter(
    (field) => list?.row.show_status === true || !field.startsWith("status"),
  );
  return shown.some((field) => before.row[field] !== after.row[field]);
}

interface Sweep {
  uid: string;
  listId: string;
  /** The titles get the numbers after this one. */
  seq: number;
}

const numbered = (condition: string) => `
  FROM (SELECT key AS k, row_number() OVER (ORDER BY key) AS n FROM list_items
        WHERE owner_uid = ?1 AND list_id = ?2 AND NOT is_deleted AND ${condition}) numbered
  WHERE owner_uid = ?1 AND key = numbered.k`;

const deleteItems = (db: SqlDatabaseLike, { uid, listId, seq, time }: Sweep & { time: number }) =>
  db
    .prepare(
      `UPDATE list_items SET is_deleted = 1, last_event = NULL, seq = ?3 + numbered.n, shared_seq = ?3 + numbered.n,
         edited = json_set(edited, '$.exists', max(?4, edited ->> 'exists')) ${numbered("true")}`,
    )
    .bind(uid, listId, seq, time);

const countItems = (db: SqlDatabaseLike, uid: string, listIds: readonly string[]) =>
  db
    .prepare(
      `UPDATE lists SET item_count =
         (SELECT count(*) FROM list_items i WHERE i.owner_uid = ?1 AND i.list_id = lists.id AND NOT i.is_deleted)
       WHERE owner_uid = ?1 AND id IN (SELECT value FROM json_each(?2))`,
    )
    .bind(uid, JSON.stringify(listIds));

const showAgain = (db: SqlDatabaseLike, { uid, listId, seq }: Sweep) =>
  db
    .prepare(`UPDATE list_items SET shared_seq = ?3 + numbered.n ${numbered("status IS NOT NULL")}`)
    .bind(uid, listId, seq);

/** Stores what can be stored. Each event gets its own answer. */
export async function push(
  db: SqlDatabaseLike,
  user: AuthUser,
  events: readonly PushedEvent[],
): Promise<PushAnswer> {
  for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
    const answer = await tryPush(db, user, events);
    if (answer) return answer;
  }
  throw new ApiError(503, "busy", "Your other phones are syncing too, try again");
}
