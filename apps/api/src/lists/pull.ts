import type { SqlDatabaseLike } from "../lib/env";
import { versionOf } from "./push";
import { COLLECTIONS, fromDatabase, type CollectionName, type JsonRow } from "./rows";

const NAMES = Object.keys(COLLECTIONS) as CollectionName[];

/** What changed in someone's own lists after `since`, oldest first. */
export async function pull(
  db: SqlDatabaseLike,
  uid: string,
  { since, limit }: { since: number; limit: number },
) {
  const [user, ...tables] = await db.batch<JsonRow>([
    db.prepare("SELECT library_id FROM users WHERE uid = ?").bind(uid),
    ...NAMES.map((name) =>
      db
        // A phone that has nothing yet doesn't have to hear what was deleted.
        .prepare(
          `SELECT * FROM ${name} WHERE owner_uid = ?1 AND seq > ?2 AND (?2 > 0 OR NOT is_deleted) ORDER BY seq LIMIT ?3`,
        )
        .bind(uid, since, limit + 1),
    ),
  ]);
  const found = NAMES.flatMap((name, index) =>
    tables[index]!.results.map((raw) => ({
      name,
      key: raw[COLLECTIONS[name].key] as string,
      ...fromDatabase(name, raw),
    })),
  ).sort((a, b) => a.seq - b.seq);
  const page = found.slice(0, limit);
  return {
    events: page.map(({ name, key, row, isDeleted, seq }) => ({
      globalSeq: seq,
      // Never the id that the phone gave it: that phone would take the row for its own edit and skip it,
      // although we may have stored something else.
      eventId: versionOf(seq),
      collectionId: name,
      type: isDeleted ? ("delete" as const) : ("update" as const),
      key,
      payload: isDeleted ? {} : row,
      timestamp: 0,
      cursor: String(seq),
    })),
    cursor: String(page.at(-1)?.seq ?? since),
    hasMore: found.length > limit,
    // A phone stops when this is another one than before: someone else signed in, or the account was deleted.
    backendId: (user!.results[0] as { library_id: string } | undefined)?.library_id,
  };
}
