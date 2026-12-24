import type {
  OutboundEvent,
  PullResponse,
  PushResponse,
  ServerEvent,
} from "event-sourced-collection";
import { Hono } from "hono";
import {
  DAILY_COMMUNITY_ADDS,
  followKey,
  isEmojiOnly,
  itemKey,
  markKey,
  memberKey,
  voteKey,
  type Follow,
  type Mark,
  type Member,
  type Notice,
  type Role,
  type SharedItem,
  type SharedList,
  type Vote,
} from "./domain.ts";

type Env = { Bindings: { DB: D1Database }; Variables: { uid: string } };

export interface Meter {
  read: number;
  written: number;
  calls: number;
}

interface Options {
  /** The real API would use its existing Firebase token middleware here. */
  authenticate: (request: Request) => string | null;
  meter?: Meter;
  /** Test hook: runs after permission checks, before the write. */
  beforeCommit?: () => Promise<void>;
  pageSize?: number;
}

class Rejected extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
const reject = (code: string, message: string): never => {
  throw new Rejected(code, message);
};

/** Who gets a change: all members of a list, or one person. */
type Audience = { listId: string } | { uid: string };
type Change = {
  collection: string;
  key: string;
  op: "put" | "delete";
  /** Omitted when the stored row stays as it is. */
  payload?: object;
  audience: Audience;
  eventId: string;
};
/** What one event does: replicated changes, plus any other statements. */
type Plan = { changes: Change[]; statements: D1PreparedStatement[] };

type StoredRow = { collection: string; key: string; payload: string };
/** Everything needed to judge one transaction, read in a single D1 call. */
interface Known {
  rows: Map<string, unknown>;
  members: { list_id: string; uid: string; role: Role }[];
  communityLists: Map<string, string>;
  communityItems: Set<string>;
}
const rowId = (collection: string, key: string) => `${collection} ${key}`;

const EDITORS: Role[] = ["owner", "editor"];

export function createApp({ authenticate, meter, beforeCommit, pageSize = 500 }: Options) {
  async function run<T = Record<string, unknown>>(
    db: D1Database,
    statements: D1PreparedStatement[],
  ) {
    const results = await db.batch<T>(statements);
    if (meter) {
      meter.calls += 1;
      for (const { meta } of results) {
        meter.read += meta.rows_read;
        meter.written += meta.rows_written;
      }
    }
    return results.map((result) => result.results);
  }

  async function one<T>(db: D1Database, statement: D1PreparedStatement): Promise<T | undefined> {
    const [rows] = await run<T>(db, [statement]);
    return rows?.[0];
  }

  /**
   * Fails the whole batch unless `uid` still has one of `roles`. D1 has no
   * interactive transactions, so the check made earlier may be out of date.
   */
  const requireRole = (db: D1Database, listId: string, uid: string, roles: Role[]) =>
    db
      .prepare(
        `INSERT INTO guard SELECT 1 WHERE NOT EXISTS (
           SELECT 1 FROM members WHERE list_id = ? AND uid = ? AND role IN (SELECT value FROM json_each(?)))`,
      )
      .bind(listId, uid, JSON.stringify(roles));

  /**
   * Statements that store the changes and point every reader's feed at them.
   * `behind[i]` is how far change i's seq lies below the clock after its bump.
   */
  function replicate(db: D1Database, changes: Change[], behind: number[]): D1PreparedStatement[] {
    return changes.flatMap((change, index) => {
      const { collection, key, op, payload, audience, eventId } = change;
      const statements: D1PreparedStatement[] = [];
      if (op === "delete") {
        statements.push(
          db.prepare("DELETE FROM rows WHERE collection = ? AND key = ?").bind(collection, key),
        );
      } else if (payload) {
        const listId = "listId" in audience ? audience.listId : null;
        const uid = "uid" in audience ? audience.uid : null;
        statements.push(
          db
            .prepare(
              `INSERT INTO rows VALUES (?, ?, ?, ?, ?)
               ON CONFLICT DO UPDATE SET payload = excluded.payload`,
            )
            .bind(collection, key, listId, uid, JSON.stringify(payload)),
        );
      }
      const readers =
        "listId" in audience ? "SELECT uid FROM members WHERE list_id = ?" : "SELECT ? AS uid";
      statements.push(
        db
          .prepare(
            `INSERT INTO feed
             SELECT uid, ?, ?, (SELECT seq FROM clock) - ?, ?, ? FROM (${readers}) WHERE true
             ON CONFLICT DO UPDATE SET seq = excluded.seq, event_id = excluded.event_id, op = excluded.op`,
          )
          .bind(
            collection,
            key,
            behind[index]!,
            eventId,
            op,
            "listId" in audience ? audience.listId : audience.uid,
          ),
      );
      return statements;
    });
  }

  const bumpClock = (db: D1Database, by: number) =>
    db.prepare("UPDATE clock SET seq = seq + ? RETURNING seq").bind(by);

  /** For changes the server makes itself (join, leave, role change). */
  const replicateNow = (db: D1Database, changes: Change[]) => [
    bumpClock(db, changes.length),
    ...replicate(
      db,
      changes,
      changes.map((_, i) => changes.length - 1 - i),
    ),
  ];

  /**
   * Puts every row of a list into one person's feed at new positions. Someone who
   * joins late gets the whole list however far their cursor already is, and
   * someone who is removed gets it all deleted.
   */
  const resendList = (db: D1Database, listId: string, uid: string, op: Change["op"]) => [
    db
      .prepare("UPDATE clock SET seq = seq + (SELECT count(*) FROM rows WHERE list_id = ?)")
      .bind(listId),
    db
      .prepare(
        `INSERT INTO feed
         SELECT ?1, collection, key, pos, 'resend:' || pos, ?3 FROM (
           SELECT collection, key,
             (SELECT seq FROM clock) - row_number() OVER (ORDER BY collection DESC, key) + 1 AS pos
           FROM rows WHERE list_id = ?2)
         WHERE true
         ON CONFLICT DO UPDATE SET seq = excluded.seq, event_id = excluded.event_id, op = excluded.op`,
      )
      .bind(uid, listId, op),
  ];

  /** One D1 call however many events there are: Workers Free allows 50 per request. */
  async function lookUp(db: D1Database, events: OutboundEvent[]) {
    const ids = JSON.stringify(events.map((event) => event.eventId));
    const keys = JSON.stringify(events.map((event) => [event.collectionId, String(event.key)]));
    // Keys start with a list id, or with the author's uid and then a list id.
    const listIds = JSON.stringify([
      ...new Set(events.flatMap((event) => String(event.key).split("/").slice(0, 2))),
    ]);
    const titles = JSON.stringify(
      events
        .filter((event) => event.collectionId === "votes")
        .map((event) => String(event.key).split("/").slice(1)),
    );
    const [receipts, rows, members, lists, items] = await run(db, [
      db
        .prepare("SELECT * FROM receipts WHERE event_id IN (SELECT value FROM json_each(?))")
        .bind(ids),
      db
        .prepare(
          `SELECT r.collection, r.key, r.payload FROM json_each(?) k CROSS JOIN rows r
           ON r.collection = k.value ->> 0 AND r.key = k.value ->> 1`,
        )
        .bind(keys),
      db
        .prepare("SELECT * FROM members WHERE list_id IN (SELECT value FROM json_each(?))")
        .bind(listIds),
      db
        .prepare(
          "SELECT id, name FROM lists WHERE kind = 'community' AND id IN (SELECT value FROM json_each(?))",
        )
        .bind(listIds),
      db
        .prepare(
          `SELECT i.list_id, i.title_key FROM json_each(?) k CROSS JOIN community_items i
           ON i.list_id = k.value ->> 0 AND i.title_key = k.value ->> 1`,
        )
        .bind(titles),
    ]);
    const known: Known = {
      rows: new Map(
        (rows as StoredRow[]).map((row) => [
          rowId(row.collection, row.key),
          JSON.parse(row.payload) as unknown,
        ]),
      ),
      members: members as unknown as Known["members"],
      communityLists: new Map(
        (lists as { id: string; name: string }[]).map((list) => [list.id, list.name]),
      ),
      communityItems: new Set(
        (items as { list_id: string; title_key: string }[]).map((row) =>
          itemKey(row.list_id, row.title_key),
        ),
      ),
    };
    return { known, receipts: receipts as { event_id: string; uid: string; seq: number }[] };
  }

  /** Decides what an event may do. The payload is only a request: owner, author and uid come from the token. */
  function plan(db: D1Database, uid: string, event: OutboundEvent, known: Known): Plan {
    const { collectionId: collection, type, eventId } = event;
    const key = String(event.key);
    const current = known.rows.get(rowId(collection, key));
    const changeTo = (audience: Audience, payload?: object): Change => ({
      collection,
      key,
      op: type === "delete" ? "delete" : "put",
      payload,
      audience,
      eventId,
    });
    const roleIn = (listId: string) =>
      known.members.find((member) => member.list_id === listId && member.uid === uid)?.role ??
      reject("FORBIDDEN", "You are not in this list");

    switch (collection) {
      case "lists": {
        const input = event.payload as Partial<SharedList>;
        const name = String(input.name ?? "")
          .trim()
          .slice(0, 60);
        // An insert for a list we already have is a rename: the phone lost our answer
        // and folded a later edit into the insert. The owner check below still applies.
        if (type === "insert" && !current) {
          if (key.length < 16) reject("INVALID", "List ids must be globally unique");
          if (!name) reject("INVALID", "A list needs a name");
          const list: SharedList = { id: key, name, owner_uid: uid, created_at: Date.now() };
          const owner: Member = { key: memberKey(key, uid), list_id: key, uid, role: "owner" };
          return {
            statements: [
              db
                .prepare("INSERT INTO lists VALUES (?, 'shared', ?, ?, 0, ?)")
                .bind(key, name, uid, list.created_at),
              db.prepare("INSERT INTO members VALUES (?, ?, 'owner')").bind(key, uid),
            ],
            changes: [
              changeTo({ listId: key }, list),
              {
                ...changeTo({ listId: key }, owner),
                collection: "members",
                key: owner.key,
                eventId: `${eventId}:owner`,
              },
            ],
          };
        }
        if (roleIn(key) !== "owner") reject("FORBIDDEN", "Only the owner can change this list");
        if (type === "delete") reject("INVALID", "Delete lists through the API");
        if (!name) reject("INVALID", "A list needs a name");
        return {
          statements: [
            requireRole(db, key, uid, ["owner"]),
            db.prepare("UPDATE lists SET name = ? WHERE id = ?").bind(name, key),
          ],
          changes: [changeTo({ listId: key }, { ...(current as SharedList), name })],
        };
      }

      case "items": {
        const [listId = "", titleKey = ""] = key.split("/");
        if (!EDITORS.includes(roleIn(listId))) reject("FORBIDDEN", "Viewers can't change titles");
        if (type === "update") reject("INVALID", "Titles are added or removed, not edited");
        if (!/^(movie|tv):\d+$/.test(titleKey)) reject("INVALID", "Not a TMDB title");
        // Someone added it first: keep theirs, so "Added by" stays true.
        const item: SharedItem = (current as SharedItem | undefined) ?? {
          key: itemKey(listId, titleKey),
          list_id: listId,
          title_key: titleKey,
          title: String((event.payload as Partial<SharedItem>).title ?? ""),
          added_by: uid,
          added_at: Date.now(),
        };
        return {
          statements: [requireRole(db, listId, uid, EDITORS)],
          changes: [changeTo({ listId }, item)],
        };
      }

      case "marks": {
        const [listId = "", titleKey = "", author] = key.split("/");
        if (author !== uid) reject("FORBIDDEN", "This is someone else's rating");
        roleIn(listId);
        const guard = requireRole(db, listId, uid, ["owner", "editor", "viewer"]);
        if (type === "delete") return { statements: [guard], changes: [changeTo({ listId })] };

        const input = event.payload as Partial<Mark>;
        const rating = input.rating ?? null;
        const emojis = input.emojis ?? "";
        if (rating !== null && !(Number.isInteger(rating) && rating >= 1 && rating <= 5)) {
          reject("INVALID", "Ratings go from 1 to 5");
        }
        if (typeof emojis !== "string" || !isEmojiOnly(emojis))
          reject("INVALID", "Up to 20 emojis, no text");
        const alreadyAsked = new Set((current as Mark | undefined)?.watched_with);
        const invited = new Set(input.watched_with ?? []);
        const watchedWith = known.members
          .filter(
            (member) => member.list_id === listId && member.uid !== uid && invited.has(member.uid),
          )
          .map((member) => member.uid);
        const mark: Mark = {
          key: markKey(listId, titleKey, uid),
          list_id: listId,
          title_key: titleKey,
          uid,
          watched_at: input.watched_at ?? null,
          rating,
          emojis,
          watched_with: watchedWith,
        };
        const notices = watchedWith
          .filter((other) => !alreadyAsked.has(other))
          .map((other): Change => {
            const notice: Notice = {
              id: `${eventId}:${other}`,
              uid: other,
              kind: "watched_with",
              from_uid: uid,
              list_id: listId,
              title_key: titleKey,
              status: "unread",
            };
            return {
              collection: "notices",
              key: notice.id,
              op: "put",
              payload: notice,
              audience: { uid: other },
              eventId: notice.id,
            };
          });
        return { statements: [guard], changes: [changeTo({ listId }, mark), ...notices] };
      }

      case "notices": {
        const notice = current as Notice | undefined;
        if (type !== "update" || notice?.uid !== uid) return reject("FORBIDDEN", "Not your notice");
        const { status } = event.payload as Partial<Notice>;
        if (status !== "unread" && status !== "done" && status !== "declined") {
          return reject("INVALID", "Unknown status");
        }
        return { statements: [], changes: [changeTo({ uid }, { ...notice, status })] };
      }

      case "votes": {
        const [author, listId = "", titleKey = ""] = key.split("/");
        if (author !== uid) reject("FORBIDDEN", "Not your vote");
        if (type === "delete") {
          return {
            statements: [
              db
                .prepare("DELETE FROM votes WHERE list_id = ? AND title_key = ? AND uid = ?")
                .bind(listId, titleKey, uid),
            ],
            changes: [changeTo({ uid })],
          };
        }
        if (!known.communityItems.has(itemKey(listId, titleKey))) {
          reject("NOT_FOUND", "This title is no longer in the list");
        }
        const vote: Vote = {
          key: voteKey(uid, listId, titleKey),
          uid,
          list_id: listId,
          title_key: titleKey,
        };
        return {
          // OR IGNORE: the same vote from two phones counts once.
          statements: [
            db.prepare("INSERT OR IGNORE INTO votes VALUES (?, ?, ?)").bind(listId, titleKey, uid),
          ],
          changes: [changeTo({ uid }, vote)],
        };
      }

      case "follows": {
        const [author, listId = ""] = key.split("/");
        if (author !== uid) reject("FORBIDDEN", "Not your follow");
        if (type === "delete") {
          return {
            statements: [
              db.prepare("DELETE FROM follows WHERE list_id = ? AND uid = ?").bind(listId, uid),
            ],
            changes: [changeTo({ uid })],
          };
        }
        const name = known.communityLists.get(listId);
        if (name === undefined) return reject("NOT_FOUND", "No such community list");
        const follow: Follow = { key: followKey(uid, listId), uid, list_id: listId, name };
        return {
          statements: [
            db
              .prepare("INSERT OR IGNORE INTO follows VALUES (?, ?, ?)")
              .bind(listId, uid, Date.now()),
          ],
          changes: [changeTo({ uid }, follow)],
        };
      }

      default:
        return reject("FORBIDDEN", `"${collection}" can't be written from a phone`);
    }
  }

  /**
   * The phone already shows the rejected edit and won't undo it by itself.
   * Sending the server's version of the row again makes it do so on its next pull.
   */
  async function sendCorrections(db: D1Database, uid: string, events: OutboundEvent[]) {
    const statements = events.map((event, index) => {
      const pos = events.length - 1 - index;
      return db
        .prepare(
          `INSERT INTO feed
           SELECT ?1, ?2, ?3, (SELECT seq FROM clock) - ?4, 'fix:' || ?5, CASE WHEN EXISTS (
             SELECT 1 FROM rows r WHERE r.collection = ?2 AND r.key = ?3 AND (r.uid = ?1 OR EXISTS (
               SELECT 1 FROM members m WHERE m.list_id = r.list_id AND m.uid = ?1))
           ) THEN 'put' ELSE 'delete' END
           WHERE true
           ON CONFLICT DO UPDATE SET seq = excluded.seq, event_id = excluded.event_id, op = excluded.op`,
        )
        .bind(uid, event.collectionId, String(event.key), pos, event.eventId);
    });
    await run(db, [bumpClock(db, events.length), ...statements]);
  }

  /** Applies the events of one client transaction: all of them, or none. */
  async function applyTransaction(
    db: D1Database,
    uid: string,
    events: OutboundEvent[],
  ): Promise<PushResponse> {
    const ids = events.map((event) => event.eventId);
    const failAll = (error: {
      code: string;
      message: string;
      retryable: boolean;
    }): PushResponse => ({
      confirmed: [],
      failed: ids.map((eventId) => ({ eventId, ...error })),
    });

    const { known, receipts: seen } = await lookUp(db, events);
    if (seen.length === ids.length && seen.every((receipt) => receipt.uid === uid)) {
      return {
        confirmed: seen.map(({ event_id, seq }) => ({ eventId: event_id, globalSeq: seq })),
      };
    }

    const plans: Plan[] = [];
    try {
      for (const event of events) plans.push(plan(db, uid, event, known));
    } catch (error) {
      if (!(error instanceof Rejected)) throw error;
      await sendCorrections(db, uid, events);
      return failAll({ code: error.code, message: error.message, retryable: false });
    }
    await beforeCommit?.();

    // Each event is confirmed one step below its own feed entry. The author
    // therefore replays the server's version of the row too (its `added_by`,
    // for example) instead of skipping it as an echo.
    const total = plans.reduce((sum, { changes }) => sum + 1 + changes.length, 0);
    let position = 0;
    const receiptBehind: number[] = [];
    const statements = plans.flatMap(({ changes, statements }, index) => {
      position += 1;
      receiptBehind.push(total - position);
      const behind = changes.map(() => total - ++position);
      return [
        ...statements,
        ...replicate(db, changes, behind),
        db
          .prepare("INSERT INTO receipts SELECT ?, ?, seq - ? FROM clock")
          .bind(ids[index]!, uid, receiptBehind[index]!),
      ];
    });

    try {
      const [clock] = await run<{ seq: number }>(db, [bumpClock(db, total), ...statements]);
      const { seq } = clock![0]!;
      return {
        confirmed: ids.map((eventId, i) => ({ eventId, globalSeq: seq - receiptBehind[i]! })),
      };
    } catch (error) {
      if (!(error instanceof Error && error.message.includes("constraint"))) throw error;
      // Something changed between the check and the write. The retry checks again.
      return failAll({ code: "RACE", message: "The list changed, try again", retryable: true });
    }
  }

  const app = new Hono<Env>();
  app.use("*", async (c, next) => {
    const uid = authenticate(c.req.raw);
    if (!uid) return c.json({ error: "Sign in first" }, 401);
    c.set("uid", uid);
    return next();
  });
  app.onError((error, c) =>
    error instanceof Rejected
      ? c.json({ error: error.message, code: error.code }, 403)
      : c.json({ error: String(error) }, 500),
  );

  app.post("/sync", async (c) => {
    const events = await c.req.json<OutboundEvent[]>();
    const groups = new Map<string, OutboundEvent[]>();
    for (const event of events) groups.set(event.txId, [...(groups.get(event.txId) ?? []), event]);

    const response = {
      confirmed: [] as PushResponse["confirmed"][number][],
      failed: [] as NonNullable<PushResponse["failed"]>[number][],
    };
    for (const group of groups.values()) {
      const result = await applyTransaction(c.env.DB, c.var.uid, group);
      response.confirmed.push(...result.confirmed);
      response.failed.push(...(result.failed ?? []));
    }
    return c.json(response satisfies PushResponse);
  });

  app.get("/sync", async (c) => {
    const since = Number(c.req.query("since") ?? 0);
    const [found = []] = await run<{
      seq: number;
      event_id: string;
      collection: string;
      key: string;
      payload: string | null;
    }>(c.env.DB, [
      c.env.DB.prepare(
        `SELECT f.seq, f.event_id, f.collection, f.key, r.payload FROM feed f
         LEFT JOIN rows r ON f.op = 'put' AND r.collection = f.collection AND r.key = f.key
         WHERE f.uid = ? AND f.seq > ? ORDER BY f.seq LIMIT ?`,
      ).bind(c.var.uid, since, pageSize + 1),
    ]);
    const page = found.slice(0, pageSize);
    const events = page.map((row): ServerEvent => ({
      globalSeq: row.seq,
      eventId: row.event_id,
      collectionId: row.collection,
      type: row.payload === null ? "delete" : "update",
      key: row.key,
      payload: row.payload === null ? {} : JSON.parse(row.payload),
      schemaVersion: 1,
      timestamp: 0,
      cursor: String(row.seq),
    }));
    return c.json({
      events,
      cursor: String(page.at(-1)?.seq ?? since),
      hasMore: found.length > pageSize,
      backendId: "shared-lists-prototype",
    } satisfies PullResponse);
  });

  // Membership: online only, because it decides what anyone may see. ----------

  const roleOf = (db: D1Database, listId: string, uid: string) =>
    one<{ role: Role }>(
      db,
      db.prepare("SELECT role FROM members WHERE list_id = ? AND uid = ?").bind(listId, uid),
    );

  app.post("/lists/:id/invites", async (c) => {
    const { role } = await c.req.json<{ role: "editor" | "viewer" }>();
    const listId = c.req.param("id");
    if ((await roleOf(c.env.DB, listId, c.var.uid))?.role !== "owner")
      reject("FORBIDDEN", "Only the owner can invite");
    const code = crypto.randomUUID();
    const expiresAt = Date.now() + 7 * 86_400_000;
    await run(c.env.DB, [
      c.env.DB.prepare("INSERT INTO invites VALUES (?, ?, ?, ?, ?)").bind(
        code,
        listId,
        role,
        c.var.uid,
        expiresAt,
      ),
    ]);
    return c.json({ code });
  });

  app.post("/invites/:code/join", async (c) => {
    const db = c.env.DB;
    const { uid } = c.var;
    const invite = await one<{ list_id: string; role: Role; expires_at: number }>(
      db,
      db.prepare("SELECT * FROM invites WHERE code = ?").bind(c.req.param("code")),
    );
    if (!invite || invite.expires_at < Date.now())
      return reject("EXPIRED", "This invite has expired");
    if (await roleOf(db, invite.list_id, uid)) return c.json({ listId: invite.list_id });
    const member: Member = {
      key: memberKey(invite.list_id, uid),
      list_id: invite.list_id,
      uid,
      role: invite.role,
    };
    await run(db, [
      db.prepare("INSERT INTO members VALUES (?, ?, ?)").bind(invite.list_id, uid, invite.role),
      ...replicateNow(db, [
        {
          collection: "members",
          key: member.key,
          op: "put",
          payload: member,
          audience: { listId: invite.list_id },
          eventId: `join:${crypto.randomUUID()}`,
        },
      ]),
      ...resendList(db, invite.list_id, uid, "put"),
    ]);
    return c.json({ listId: invite.list_id });
  });

  app.patch("/lists/:id/members/:uid", async (c) => {
    const { id: listId, uid } = c.req.param();
    const { role } = await c.req.json<{ role: "editor" | "viewer" }>();
    if ((await roleOf(c.env.DB, listId, c.var.uid))?.role !== "owner")
      reject("FORBIDDEN", "Only the owner can do this");
    if (uid === c.var.uid) reject("INVALID", "The owner's role can't change");
    if (!(await roleOf(c.env.DB, listId, uid))) reject("NOT_FOUND", "Not a member");
    const member: Member = { key: memberKey(listId, uid), list_id: listId, uid, role };
    await run(c.env.DB, [
      c.env.DB.prepare("UPDATE members SET role = ? WHERE list_id = ? AND uid = ?").bind(
        role,
        listId,
        uid,
      ),
      ...replicateNow(c.env.DB, [
        {
          collection: "members",
          key: member.key,
          op: "put",
          payload: member,
          audience: { listId },
          eventId: crypto.randomUUID(),
        },
      ]),
    ]);
    return c.json(member);
  });

  /** The owner removes someone, or someone leaves. */
  app.delete("/lists/:id/members/:uid", async (c) => {
    const { id: listId, uid } = c.req.param();
    const mine = await roleOf(c.env.DB, listId, c.var.uid);
    if (mine?.role !== "owner" && uid !== c.var.uid)
      reject("FORBIDDEN", "Only the owner can remove people");
    if ((await roleOf(c.env.DB, listId, uid))?.role === "owner")
      reject("INVALID", "The owner can't leave");
    await run(c.env.DB, [
      // Before the membership goes, so the person removed is told as well.
      ...resendList(c.env.DB, listId, uid, "delete"),
      c.env.DB.prepare("DELETE FROM members WHERE list_id = ? AND uid = ?").bind(listId, uid),
      ...replicateNow(c.env.DB, [
        {
          collection: "members",
          key: memberKey(listId, uid),
          op: "delete",
          audience: { listId },
          eventId: crypto.randomUUID(),
        },
      ]),
    ]);
    return c.body(null, 204);
  });

  // Community: online only. Following and voting go through /sync instead. -----

  app.post("/community", async (c) => {
    const { name } = await c.req.json<{ name: string }>();
    const id = crypto.randomUUID();
    await run(c.env.DB, [
      c.env.DB.prepare("INSERT INTO lists VALUES (?, 'community', ?, ?, 0, ?)").bind(
        id,
        name,
        c.var.uid,
        Date.now(),
      ),
    ]);
    return c.json({ id });
  });

  app.get("/community", async (c) => {
    const [lists] = await run(c.env.DB, [
      c.env.DB.prepare(
        "SELECT id, name, follower_count FROM lists WHERE kind = 'community' ORDER BY follower_count DESC LIMIT 20",
      ),
    ]);
    return c.json(lists);
  });

  app.post("/community/:id/items", async (c) => {
    const { titleKey, title } = await c.req.json<{ titleKey: string; title: string }>();
    const listId = c.req.param("id");
    const { uid } = c.var;
    const added = await one(
      c.env.DB,
      // The daily limit is part of the insert, so parallel requests can't get past it.
      c.env.DB.prepare(
        `INSERT INTO community_items
         SELECT ?1, ?2, ?3, ?4, ?5, 0
         WHERE EXISTS (SELECT 1 FROM lists WHERE id = ?1 AND kind = 'community')
           AND (SELECT count(*) FROM community_items WHERE list_id = ?1 AND added_by = ?4 AND added_at > ?5 - 86400000) < ?6
         ON CONFLICT DO NOTHING RETURNING title_key`,
      ).bind(listId, titleKey, title, uid, Date.now(), DAILY_COMMUNITY_ADDS),
    );
    if (added) return c.json({ status: "added" });
    const exists = await one(
      c.env.DB,
      c.env.DB.prepare("SELECT 1 FROM community_items WHERE list_id = ? AND title_key = ?").bind(
        listId,
        titleKey,
      ),
    );
    // The app turns this into a vote (frame 14).
    if (exists) return c.json({ status: "already_there" });
    return reject("LIMIT", "You can add 5 titles a day");
  });

  app.get("/community/:id/items", async (c) => {
    const [items] = await run(c.env.DB, [
      c.env.DB.prepare(
        "SELECT title_key, title, added_by, votes FROM community_items WHERE list_id = ? ORDER BY votes DESC LIMIT 50",
      ).bind(c.req.param("id")),
    ]);
    return c.json(items);
  });

  return app;
}
