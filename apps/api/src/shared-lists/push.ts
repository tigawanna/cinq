import type { z } from "zod";
import {
  markKey,
  memberKey,
  sharedItemKey,
  type SharedList,
  type SharedListItem,
  type SharedListMark,
  type SharedListMember,
} from "../contract";
import type { AuthUser, SqlDatabaseLike, SqlStatementLike } from "../lib/env";
import { itemInput, listInput, markInput, type PushedEvent } from "../schemas/shared-lists";
import { bumpClock, guard, isConstraintError, replicate, type Change } from "./statements";

export interface PushAnswer {
  confirmed: { eventId: string; globalSeq: number }[];
  failed: { eventId: string; code: string; message: string; retryable: boolean }[];
}

/** An edit that will never be allowed. The phone takes it back and does not retry. */
class Rejected extends Error {
  constructor(
    readonly code: "INVALID" | "FORBIDDEN",
    message: string,
  ) {
    super(message);
  }
}
const invalid = (message: string) => new Rejected("INVALID", message);
const forbidden = (message: string) => new Rejected("FORBIDDEN", message);

function parse<S extends z.ZodType>(schema: S, payload: unknown): z.output<S> {
  const result = schema.safeParse(payload);
  if (!result.success) throw invalid(result.error.issues[0]?.message ?? "Invalid row");
  return result.data;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** A phone's clock may be ahead; nothing may sort as newer than now. */
const notInFuture = (time: number) => Math.min(time, Date.now());

export const displayName = (user: AuthUser) => user.name?.trim().slice(0, 60) || "Someone";

const listIdOf = (event: PushedEvent) => event.key.split("/")[0]!;
const rowId = (collection: string, key: string) => `${collection} ${key}`;
const rowIdOf = (event: PushedEvent) => rowId(event.collectionId, event.key);

/** Everything needed to judge one transaction, read in one call to D1. */
interface Known {
  rows: Map<string, unknown>;
  /** The author's role in each list they are in. */
  roles: Map<string, string>;
  receipts: Map<string, { uid: string; seq: number }>;
}

async function lookUp(db: SqlDatabaseLike, user: AuthUser, events: PushedEvent[]): Promise<Known> {
  const [rows, roles, receipts] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT r.collection, r.key, r.payload FROM json_each(?) k CROSS JOIN rows r
         ON r.collection = k.value ->> 0 AND r.key = k.value ->> 1`,
      )
      .bind(JSON.stringify(events.map((event) => [event.collectionId, event.key]))),
    db
      .prepare(
        `SELECT m.list_id, m.role FROM json_each(?) k CROSS JOIN members m
         ON m.list_id = k.value AND m.uid = ?`,
      )
      .bind(JSON.stringify([...new Set(events.map(listIdOf))]), user.uid),
    db
      .prepare(
        `SELECT r.event_id, r.uid, r.seq FROM json_each(?) k CROSS JOIN receipts r
         ON r.event_id = k.value`,
      )
      .bind(JSON.stringify(events.map((event) => event.eventId))),
  ]);
  return {
    rows: new Map(
      (rows!.results as { collection: string; key: string; payload: string }[]).map((row) => [
        rowId(row.collection, row.key),
        JSON.parse(row.payload) as unknown,
      ]),
    ),
    roles: new Map(
      (roles!.results as { list_id: string; role: string }[]).map((row) => [row.list_id, row.role]),
    ),
    receipts: new Map(
      (receipts!.results as { event_id: string; uid: string; seq: number }[]).map((row) => [
        row.event_id,
        row,
      ]),
    ),
  };
}

interface Plan {
  changes: Change[];
  /** Anything besides storing the changes. */
  statements: SqlStatementLike[];
}

/**
 * Decides what one event may do. Its payload is only a request: who owns, adds and
 * rates comes from the token. A list it creates is added to `known`, so later
 * events of the same transaction can put titles in it.
 */
function plan(db: SqlDatabaseLike, user: AuthUser, event: PushedEvent, known: Known): Plan {
  const { uid } = user;
  const { collectionId: collection, key, type } = event;
  const listId = listIdOf(event);
  const current = known.rows.get(rowIdOf(event));
  const role = known.roles.get(listId);
  const change = (row: object | null): Change => ({ collection, key, listId, row });

  // Not `type === "insert"`: a phone that lost our answer folds a rename into the insert.
  if (collection === "lists" && !current && !role && type === "insert") {
    if (!UUID.test(key)) throw invalid("Not a list id");
    const input = parse(listInput, event.payload);
    const list: SharedList = {
      id: key,
      name: input.name,
      owner_uid: uid,
      created_at: notInFuture(input.created_at ?? Date.now()),
    };
    const owner: SharedListMember = {
      key: memberKey(key, uid),
      list_id: key,
      uid,
      name: displayName(user),
      role: "owner",
    };
    known.roles.set(key, "owner");
    return {
      statements: [
        guard(db, "NOT EXISTS (SELECT 1 FROM members WHERE list_id = ?)", key),
        db.prepare("INSERT INTO members VALUES (?, ?, 'owner')").bind(key, uid),
      ],
      changes: [change(list), { collection: "members", key: owner.key, listId, row: owner }],
    };
  }

  if (!role) throw forbidden("You are not in this list");
  switch (collection) {
    case "lists": {
      if (role !== "owner") throw forbidden("Only the owner can change this list");
      if (type === "delete") throw invalid("Lists are deleted online");
      const { name } = parse(listInput, event.payload);
      return { statements: [], changes: [change({ ...(current as SharedList), name })] };
    }

    case "items": {
      if (type === "delete") return { statements: [], changes: [change(null)] };
      const input = parse(itemInput, event.payload);
      if (key !== sharedItemKey(listId, input.media_type, input.id)) throw invalid("Wrong key");
      // Whoever added it first keeps the credit.
      const item: SharedListItem = (current as SharedListItem | undefined) ?? {
        ...input,
        key,
        list_id: listId,
        added_at: notInFuture(input.added_at),
        added_by: uid,
      };
      return { statements: [], changes: [change(item)] };
    }

    case "marks": {
      if (!key.endsWith(`/${uid}`)) throw forbidden("This is someone else's rating");
      if (type === "delete") return { statements: [], changes: [change(null)] };
      const input = parse(markInput, event.payload);
      if (key !== markKey(listId, input.media_type, input.id, uid)) throw invalid("Wrong key");
      const mark: SharedListMark = {
        ...input,
        key,
        list_id: listId,
        uid,
        watched_at: input.watched_at === null ? null : notInFuture(input.watched_at),
      };
      return { statements: [], changes: [change(mark)] };
    }

    default:
      throw forbidden(`"${collection}" can't be written from a phone`);
  }
}

/**
 * The phone still shows an edit we refused. Sending it the row as we have it
 * replaces the edit on its next pull.
 */
async function sendCorrections(db: SqlDatabaseLike, uid: string, events: PushedEvent[]) {
  await db.batch([
    bumpClock(db, events.length),
    ...events.map((event, index) =>
      db
        .prepare(
          `INSERT INTO feed
           SELECT ?1, ?2, ?3, (SELECT seq FROM clock) - ?4, CASE WHEN EXISTS (
             SELECT 1 FROM rows r JOIN members m ON m.list_id = r.list_id AND m.uid = ?1
             WHERE r.collection = ?2 AND r.key = ?3) THEN 'put' ELSE 'delete' END
           WHERE true
           ON CONFLICT DO UPDATE SET seq = excluded.seq, op = excluded.op`,
        )
        .bind(uid, event.collectionId, event.key, events.length - 1 - index),
    ),
  ]);
}

/** Applies the events of one transaction on the phone: all of them, or none. */
async function applyTransaction(
  db: SqlDatabaseLike,
  user: AuthUser,
  events: PushedEvent[],
): Promise<PushAnswer> {
  const known = await lookUp(db, user, events);
  // Some may have arrived already: the phone lost our answer, then edited one of them.
  const confirmed: PushAnswer["confirmed"] = [];
  const fresh: PushedEvent[] = [];
  for (const event of events) {
    const receipt = known.receipts.get(event.eventId);
    if (receipt?.uid === user.uid) {
      confirmed.push({ eventId: event.eventId, globalSeq: receipt.seq });
    } else fresh.push(event);
  }
  if (fresh.length === 0) return { confirmed, failed: [] };
  const fail = (error: { code: string; message: string; retryable: boolean }): PushAnswer => ({
    confirmed,
    failed: fresh.map(({ eventId }) => ({ eventId, ...error })),
  });

  // The roles this decision rests on, checked again while writing.
  const stillMember = new Map(known.roles);
  let plans: (Plan & { event: PushedEvent })[];
  try {
    plans = fresh.map((event) => ({ event, ...plan(db, user, event, known) }));
  } catch (error) {
    if (!(error instanceof Rejected)) throw error;
    await sendCorrections(db, user.uid, fresh);
    return fail({ code: error.code, message: error.message, retryable: false });
  }

  // Each event is confirmed one step below its place in the feed. Its author then
  // pulls the row as we stored it, which can differ from what they sent.
  const total = plans.reduce((sum, { changes }) => sum + 1 + changes.length, 0);
  let position = 0;
  const receipts: [eventId: string, behind: number][] = [];
  const changes: Change[] = [];
  const behind: number[] = [];
  for (const planned of plans) {
    receipts.push([planned.event.eventId, total - ++position]);
    for (const change of planned.changes) {
      changes.push(change);
      behind.push(total - ++position);
    }
  }

  try {
    const [clock] = await db.batch<{ seq: number }>([
      bumpClock(db, total),
      ...plans.flatMap(({ statements }) => statements),
      ...[...stillMember].map(([listId, role]) =>
        guard(
          db,
          "EXISTS (SELECT 1 FROM members WHERE list_id = ? AND uid = ? AND role = ?)",
          listId,
          user.uid,
          role,
        ),
      ),
      ...replicate(db, changes, behind),
      db
        .prepare(
          `INSERT INTO receipts
           SELECT r.value ->> 0, ?, clock.seq - (r.value ->> 1), ? FROM json_each(?) r, clock`,
        )
        .bind(user.uid, Date.now(), JSON.stringify(receipts)),
    ]);
    const { seq } = clock!.results[0]!;
    for (const [eventId, below] of receipts) confirmed.push({ eventId, globalSeq: seq - below });
    return { confirmed, failed: [] };
  } catch (error) {
    if (!isConstraintError(error)) throw error;
    // Something changed between the check and the write. The retry checks again.
    return fail({ code: "RACE", message: "The list changed, try again", retryable: true });
  }
}

export function groupByTransaction(events: PushedEvent[]): PushedEvent[][] {
  const groups = new Map<string, PushedEvent[]>();
  for (const event of events) {
    const group = groups.get(event.txId);
    if (group) group.push(event);
    else groups.set(event.txId, [event]);
  }
  return [...groups.values()];
}

export async function push(
  db: SqlDatabaseLike,
  user: AuthUser,
  transactions: PushedEvent[][],
): Promise<PushAnswer> {
  const answer: PushAnswer = { confirmed: [], failed: [] };
  // One at a time: a later one may use a list that an earlier one creates.
  for (const events of transactions) {
    const { confirmed, failed } = await applyTransaction(db, user, events);
    answer.confirmed.push(...confirmed);
    answer.failed.push(...failed);
  }
  return answer;
}
