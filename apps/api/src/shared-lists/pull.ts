import type { SqlDatabaseLike } from "../lib/env";

const PAGE_SIZE = 500;

/** What changed for one person after `since`, oldest first. */
export async function pull(db: SqlDatabaseLike, uid: string, since: number) {
  const [feed, clock] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT f.seq, f.collection, f.key, r.payload FROM feed f
         LEFT JOIN rows r ON f.op = 'put' AND r.collection = f.collection AND r.key = f.key
         WHERE f.uid = ? AND f.seq > ? ORDER BY f.seq LIMIT ?`,
      )
      .bind(uid, since, PAGE_SIZE + 1),
    db.prepare("SELECT database_id FROM clock"),
  ]);
  const found = feed!.results as {
    seq: number;
    collection: string;
    key: string;
    payload: string | null;
  }[];
  const page = found.slice(0, PAGE_SIZE);
  return {
    events: page.map(({ seq, collection, key, payload }) => ({
      globalSeq: seq,
      // Never the id the author gave it: their phone would take the row for its own
      // edit and skip it, although we may have stored something else.
      eventId: `seq:${seq}`,
      collectionId: collection,
      type: payload === null ? ("delete" as const) : ("update" as const),
      key,
      payload: payload === null ? {} : (JSON.parse(payload) as Record<string, unknown>),
      timestamp: 0,
      cursor: String(seq),
    })),
    cursor: String(page.at(-1)?.seq ?? since),
    hasMore: found.length > PAGE_SIZE,
    backendId: (clock!.results[0] as { database_id: string }).database_id,
  };
}
