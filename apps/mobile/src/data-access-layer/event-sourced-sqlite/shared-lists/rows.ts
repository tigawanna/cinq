import { items, lists, marks } from "@cinq/db/phone/shared-lists";
import type { MediaType } from "@cinq/tmdb";
import { desc, eq } from "drizzle-orm";
import type { WatchlistItem } from "../../event-sourced/rows/watchlist-rows";
import type { SharedLists } from "./database";

/**
 * Edits of shared lists. They work offline and are sent at the next sync slot. The
 * server decides who may do what, and fills in who owns, added or rated something.
 */

/** The API takes at most this many events in one transaction. */
const TITLES_PER_TRANSACTION = 400;

export const sharedItemKey = (listId: string, type: MediaType, id: number) => `${listId}/${type}:${id}`;

interface NewSharedList {
  name: string;
  titles: readonly WatchlistItem[];
}

/** Creates a shared list holding copies of these titles. Resolves to its id. */
export async function createSharedList({ db, events, uid }: SharedLists, { name, titles }: NewSharedList) {
  const id = crypto.randomUUID();
  const rows = titles.map((title) => ({
    ...title,
    key: sharedItemKey(id, title.media_type, title.id),
    list_id: id,
    added_by: uid,
  }));
  for (let from = 0; from === 0 || from < rows.length; from += TITLES_PER_TRANSACTION) {
    await events.transaction(() => {
      if (from === 0) db.insert(lists).values({ id, name, owner_uid: uid, created_at: Date.now() }).run();
      const part = rows.slice(from, from + TITLES_PER_TRANSACTION);
      if (part.length > 0) db.insert(items).values(part).run();
    });
  }
  return id;
}

export async function addSharedTitle({ db, events, uid }: SharedLists, listId: string, title: WatchlistItem) {
  const key = sharedItemKey(listId, title.media_type, title.id);
  await events.transaction(() => {
    db.insert(items)
      .values({ ...title, key, list_id: listId, added_by: uid })
      .onConflictDoNothing()
      .run();
  });
}

export async function removeSharedTitle({ db, events }: SharedLists, key: string) {
  await events.transaction(() => void db.delete(items).where(eq(items.key, key)).run());
}

/** Only the owner's new name is accepted. */
export async function renameSharedList({ db, events }: SharedLists, id: string, name: string) {
  await events.transaction(() => void db.update(lists).set({ name }).where(eq(lists.id, id)).run());
}

interface Mark {
  watched_at: number | null;
  /** 1 to 5. */
  rating: number | null;
}

/** What this person thinks of a title in a shared list. */
export async function markSharedTitle(
  { db, events, uid }: SharedLists,
  title: { list_id: string; media_type: MediaType; id: number },
  mark: Mark,
) {
  const { list_id, media_type, id } = title;
  const key = `${sharedItemKey(list_id, media_type, id)}/${uid}`;
  await events.transaction(() => {
    db.insert(marks)
      .values({ key, list_id, media_type, id, uid, ...mark })
      .onConflictDoUpdate({ target: marks.key, set: mark })
      .run();
  });
}

/** The titles of a shared list, newest first. */
export function readSharedTitles({ db }: Pick<SharedLists, "db">, listId: string) {
  return db.select().from(items).where(eq(items.list_id, listId)).orderBy(desc(items.added_at)).all();
}
