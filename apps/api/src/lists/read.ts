/** Lists of other people. This is the only place that decides who may see one. */
import type {
  FriendListsResponse,
  ListItemRow,
  ListVisibility,
  ReadListResponse,
} from "../contract";
import { first } from "../lib/database";
import type { AuthUser, SqlDatabaseLike } from "../lib/env";
import { notFound } from "../lib/errors";
import { COLLECTIONS, type JsonRow } from "./rows";

/** ?1 is who asks, or null. `l` is the list. */
const MAY_READ = `l.is_deleted = 0 AND (l.owner_uid = ?1 OR l.visibility = 'public' OR (
  l.visibility = 'friends' AND EXISTS (SELECT 1 FROM friends f WHERE f.uid = l.owner_uid AND f.friend_uid = ?1)))`;

export interface ListRef {
  ownerUid: string;
  listId: string;
}

/** A list that isn't there and one you may not see look the same. */
const noSuchList = () => notFound("No such list");

export async function readList(
  db: SqlDatabaseLike,
  user: AuthUser | null,
  { ownerUid, listId }: ListRef,
  { after, limit }: { after: number; limit: number },
): Promise<ReadListResponse> {
  const params = [user?.uid ?? null, ownerUid, listId];
  const [lists, items] = await db.batch<JsonRow>([
    db
      .prepare(
        `SELECT l.id, l.name, l.visibility, l.show_status, u.name AS owner_name
         FROM lists l JOIN users u ON u.uid = l.owner_uid
         WHERE l.owner_uid = ?2 AND l.id = ?3 AND ${MAY_READ}`,
      )
      .bind(...params),
    db
      .prepare(
        `SELECT i.* FROM lists l CROSS JOIN list_items i ON i.owner_uid = l.owner_uid AND i.list_id = l.id
         WHERE l.owner_uid = ?2 AND l.id = ?3 AND ${MAY_READ}
           AND i.shared_seq > ?4 AND (?4 > 0 OR NOT i.is_deleted)
         ORDER BY i.shared_seq LIMIT ?5`,
      )
      .bind(...params, after, limit + 1),
  ]);
  const list = lists!.results[0];
  if (!list) throw noSuchList();
  const showsStatus = list.show_status === 1 || user?.uid === ownerUid;
  const page = items!.results.slice(0, limit);
  return {
    list: {
      id: listId,
      name: list.name as string | null,
      visibility: list.visibility as ListVisibility,
      show_status: list.show_status === 1,
      owner: { uid: ownerUid, name: list.owner_name as string },
    },
    items: page
      .filter((raw) => raw.is_deleted === 0)
      .map((raw) => {
        const row = Object.fromEntries(
          COLLECTIONS.list_items.fields.map((field) => [field, raw[field]]),
        );
        return {
          ...row,
          ...(showsStatus ? {} : { status: null, status_at: null }),
        } as unknown as ListItemRow;
      }),
    removed: page.filter((raw) => raw.is_deleted === 1).map((raw) => raw.key as string),
    cursor: (page.at(-1)?.shared_seq as number | undefined) ?? after,
    hasMore: items!.results.length > limit,
  };
}

/** Which friends have which lists, and how much is new. A page is a number of friends, so that it stays cheap. */
export async function readFriendLists(
  db: SqlDatabaseLike,
  user: AuthUser,
  { after, limit }: { after: string; limit: number },
): Promise<FriendListsResponse> {
  const [friends, lists] = await db.batch<JsonRow>([
    db
      .prepare(
        "SELECT friend_uid FROM friends WHERE uid = ? AND friend_uid > ? ORDER BY friend_uid LIMIT ?",
      )
      .bind(user.uid, after, limit + 1),
    db
      .prepare(
        `SELECT l.owner_uid, u.name AS owner_name, l.id, l.name, r.pinned_at,
           l.item_count AS count,
           iif(r.seen_seq > 0, (SELECT count(*) FROM list_items i
            WHERE i.owner_uid = l.owner_uid AND i.list_id = l.id AND i.shared_seq > r.seen_seq), l.item_count) AS changes
         FROM (SELECT friend_uid FROM friends WHERE uid = ?1 AND friend_uid > ?2 ORDER BY friend_uid LIMIT ?3) f
         CROSS JOIN lists l ON l.owner_uid = f.friend_uid
         JOIN users u ON u.uid = l.owner_uid
         LEFT JOIN list_reads r ON r.uid = ?1 AND r.owner_uid = l.owner_uid AND r.list_id = l.id
         WHERE l.visibility <> 'private' AND l.is_deleted = 0
         ORDER BY l.owner_uid, l.created_at, l.id`,
      )
      .bind(user.uid, after, limit),
  ]);
  const uids = friends!.results.map((row) => row.friend_uid as string);
  return {
    lists: lists!.results.map((raw) => ({
      owner: { uid: raw.owner_uid as string, name: raw.owner_name as string },
      id: raw.id as string,
      name: raw.name as string | null,
      count: raw.count as number,
      changes: raw.changes as number,
      pinned: raw.pinned_at !== null,
    })),
    next: uids.length > limit ? uids[limit - 1]! : null,
  };
}

/** Remembers how far someone has read a list, or that they pinned it. */
export async function markList(
  db: SqlDatabaseLike,
  user: AuthUser,
  { ownerUid, listId }: ListRef,
  { seen = 0, pinned }: { seen?: number; pinned?: boolean },
) {
  const now = Date.now();
  const marked = await first(
    db,
    db
      .prepare(
        `INSERT INTO list_reads
         SELECT ?1, l.owner_uid, l.id, min(?4, u.seq), iif(?5, ?6, NULL)
         FROM lists l JOIN users u ON u.uid = l.owner_uid
         WHERE l.owner_uid = ?2 AND l.id = ?3 AND ${MAY_READ}
         ON CONFLICT DO UPDATE SET
           -- Two phones can report out of order.
           seen_seq = max(seen_seq, excluded.seen_seq),
           pinned_at = CASE WHEN ?5 IS NULL THEN pinned_at WHEN ?5 THEN ifnull(pinned_at, ?6) END
         RETURNING 1`,
      )
      .bind(user.uid, ownerUid, listId, seen, pinned === undefined ? null : Number(pinned), now),
  );
  if (!marked) throw noSuchList();
}
