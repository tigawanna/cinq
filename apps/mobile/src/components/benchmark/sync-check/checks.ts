import { items, marks } from "@cinq/db/phone/shared-lists";
import { sql } from "drizzle-orm";
import { deleteDatabaseAsync } from "expo-sqlite";
import { createDbHandle } from "@/data-access-layer/event-sourced/collection";
import {
  DEFAULT_LIST_ID,
  mergeWatchlists as mergeOldWatchlists,
  type WatchlistItem,
} from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import { createSqliteDbHandle } from "@/data-access-layer/event-sourced-sqlite/database";
import { importOldLibrary } from "@/data-access-layer/event-sourced-sqlite/import-old-library";
import {
  acquireSharedLists,
  type SharedLists,
} from "@/data-access-layer/event-sourced-sqlite/shared-lists/database";
import {
  addSharedTitle,
  createSharedList,
  markSharedTitle,
  readSharedTitles,
  removeSharedTitle,
  renameSharedList,
  sharedItemKey,
} from "@/data-access-layer/event-sourced-sqlite/shared-lists/rows";
import {
  deleteWatchlist,
  mergeWatchlists,
  readListItems,
  readListSummaries,
  toggleInList,
} from "@/data-access-layer/event-sourced-sqlite/watchlist-rows";
import { createCheckApi, type CheckApi } from "./check-api";

export type Log = (label: string, value: unknown) => void | Promise<void>;

export function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const round = (ms: number) => Math.round(ms * 10) / 10;

async function time<T>(work: () => T | Promise<T>): Promise<{ ms: number; value: T }> {
  const start = performance.now();
  const value = await work();
  return { ms: round(performance.now() - start), value };
}

async function median(runs: number, work: (run: number) => unknown): Promise<number> {
  const times: number[] = [];
  for (let run = 0; run < runs; run++) times.push((await time(() => work(run))).ms);
  return times.sort((a, b) => a - b)[Math.floor(runs / 2)] ?? 0;
}

function titleAt(index: number, listId = "check"): WatchlistItem {
  return {
    key: `${listId}/movie:${index}`,
    list_id: listId,
    id: index,
    media_type: "movie",
    title: `Film ${index}`,
    poster_path: `/poster-${index}.jpg`,
    backdrop_path: null,
    release_date: "2024-01-01",
    vote_average: 7.5,
    added_at: 1_750_000_000_000 + index,
  };
}
export const titles = (count: number, from = 1, listId?: string) =>
  Array.from({ length: count }, (_, index) => titleAt(from + index, listId));

/** The private lists with 10,000 titles, in a file of their own. */
export async function checkPrivateLists(log: Log) {
  const file = "cinq-check-lists.sqlite";
  await deleteDatabaseAsync(file).catch(() => undefined);
  const handle = createSqliteDbHandle(file);
  let db = (await time(handle.ensureDb)).value;
  const incoming = {
    lists: Array.from({ length: 19 }, (_, index) => ({ id: `list-${index}`, name: `List ${index}`, created_at: index })),
    items: Array.from({ length: 20 }, (_, list) =>
      titles(500, 1, list === 0 ? DEFAULT_LIST_ID : `list-${list - 1}`),
    ).flat(),
  };
  const imported = await time(() => mergeWatchlists({ db, incoming }));
  check(imported.value.added === 10_000, `imported ${imported.value.added}`);

  await handle.close();
  const reopened = await time(handle.ensureDb);
  db = reopened.value;
  const media = { id: 900_000, media_type: "movie" as const, title: "Target", poster_path: null, backdrop_path: null };
  const toggle = await median(20, () => toggleInList({ db, media, listId: DEFAULT_LIST_ID }));
  check(!db.savedTitles.has(`${DEFAULT_LIST_ID}/movie:900000`), "an even number of taps left the title saved");
  const summaries = await median(5, () => readListSummaries(db));
  const oneList = await median(5, () => readListItems(db, DEFAULT_LIST_ID));
  check(readListSummaries(db).every((list) => list.count === 500), "a list lost titles");
  await deleteWatchlist({ db, id: "list-3" });
  check(readListItems(db, "list-3").length === 0, "the deleted list still has titles");
  await handle.close();
  await deleteDatabaseAsync(file);
  await log("private lists, 10,000 titles, ms", {
    import: imported.ms,
    open: reopened.ms,
    tapBookmark: toggle,
    allLists: summaries,
    openListOf500: oneList,
  });
}

/** Lists saved by the previous version of the app arrive in the new file, once. */
export async function checkImport(log: Log) {
  const [oldFile, newFile] = ["cinq-check-old.sqlite", "cinq-check-imported.sqlite"];
  for (const file of [oldFile, newFile]) await deleteDatabaseAsync(file).catch(() => undefined);
  const old = createDbHandle(oldFile);
  await old.ensureDb();
  const list = { id: "weekend", name: "Weekend", created_at: 1 };
  await mergeOldWatchlists({ db: old.db, incoming: { lists: [list], items: titles(2000, 1, list.id) } });
  await old.close();

  const handle = createSqliteDbHandle(newFile, importOldLibrary(oldFile));
  const first = await time(handle.ensureDb);
  const imported = readListItems(first.value, list.id);
  check(imported.length === 2000, `imported ${imported.length} of 2,000 titles`);
  check(JSON.stringify(imported[0]) === JSON.stringify(titleAt(2000, list.id)), "a title changed on the way");
  await deleteWatchlist({ db: first.value, id: list.id });
  await handle.close();
  const second = await time(handle.ensureDb);
  check(readListItems(second.value, list.id).length === 0, "the lists were imported twice");
  await handle.close();
  for (const file of [oldFile, newFile]) await deleteDatabaseAsync(file);
  await log("import of 2,000 old titles, ms", { firstStart: first.ms, nextStart: second.ms });
}

interface CheckPhone {
  lists: SharedLists;
  api: CheckApi;
  release: () => Promise<void>;
}

async function openPhone(uid: string): Promise<CheckPhone> {
  const api = await createCheckApi(uid);
  return { api, ...(await acquireSharedLists({ uid, api })) };
}

async function inviteTo(listId: string, owner: CheckPhone, friend: CheckPhone) {
  const { code } = await owner.api.post<{ code: string }>(`/v1/lists/${listId}/invites`, undefined, {});
  await friend.api.post(`/v1/invites/${code}/join`, undefined, {});
}

const content = ({ lists }: CheckPhone, listId: string) =>
  JSON.stringify([
    lists.db.all(sql`SELECT * FROM lists WHERE id = ${listId}`),
    lists.db.select().from(items).where(sql`list_id = ${listId}`).orderBy(items.key).all(),
    lists.db.select().from(marks).where(sql`list_id = ${listId}`).orderBy(marks.key).all(),
  ]);

/** Two accounts share a list through the real API. */
export async function checkSharing(log: Log) {
  const run = Date.now().toString(36);
  const owner = await openPhone(`owner-${run}`);
  const friend = await openPhone(`friend-${run}`);
  try {
    const share = await time(() => createSharedList(owner.lists, { name: "Marathon", titles: titles(1000) }));
    const listId = share.value;
    const push = await time(() => owner.lists.events.sync());
    await inviteTo(listId, owner, friend);
    const pull = await time(() => friend.lists.events.sync());
    check(readSharedTitles(friend.lists, listId).length === 1000, "the friend did not get every title");
    const idle = await time(() => friend.lists.events.sync());
    await log("shared list of 1,000 titles, ms", {
      share: share.ms,
      push: push.ms,
      pull: pull.ms,
      nothingNew: idle.ms,
      requests: owner.api.requests,
    });

    // Both edit offline, then the answer to a push gets lost.
    owner.api.network.online = friend.api.network.online = false;
    await renameSharedList(owner.lists, listId, "Marathon 2");
    await addSharedTitle(friend.lists, listId, titleAt(5000));
    await removeSharedTitle(owner.lists, sharedItemKey(listId, "movie", 1));
    await markSharedTitle(friend.lists, { list_id: listId, media_type: "movie", id: 2 }, { watched_at: 1, rating: 5 });
    await markSharedTitle(owner.lists, { list_id: listId, media_type: "movie", id: 2 }, { watched_at: null, rating: 2 });
    const failed = await friend.lists.events.sync().then(() => false, () => true);
    check(failed, "a sync without a connection succeeded");
    owner.api.network.online = friend.api.network.online = true;
    friend.api.network.loseNextAnswer = true;
    await friend.lists.events.sync().catch(() => undefined);
    await friend.lists.events.sync();

    // The API refuses a friend's rename and puts the old name back.
    await renameSharedList(friend.lists, listId, "Not yours");
    for (const phone of [friend, owner, friend, owner]) await phone.lists.events.sync();

    check(content(owner, listId) === content(friend, listId), "the two phones differ");
    const shared = readSharedTitles(owner.lists, listId);
    check(shared.length === 1000, `1,000 titles expected, not ${shared.length}`);
    check(shared.some(({ id, added_by }) => id === 5000 && added_by === friend.lists.uid), "the friend's title is missing");
    check(owner.lists.db.select().from(marks).all().length === 2, "both ratings should be there");
    check(content(owner, listId).includes("Marathon 2"), "the owner's new name is missing");
    for (const { lists } of [owner, friend]) {
      check((await lists.events.pendingEvents()).length === 0, "an edit is still waiting");
    }
    const refused = await friend.lists.events.deadLetters();
    check(refused.length === 1, `one refused edit expected, not ${refused.length}`);
    await log("sharing", "offline edits, a lost answer and a refused edit: both phones equal");
  } finally {
    await owner.release();
    await friend.release();
  }
  await deleteDatabaseAsync(`cinq-shared-${owner.lists.uid}.sqlite`);
  await deleteDatabaseAsync(`cinq-shared-${friend.lists.uid}.sqlite`);
}

const KILLED_UID = "check-killed";

/** Edits and syncs without end, until something kills the app. */
export async function runUntilKilled(log: Log) {
  const { lists } = await openPhone(KILLED_UID);
  const existing = lists.db.get<{ id: string } | undefined>(sql`SELECT id FROM lists LIMIT 1`);
  const listId = existing?.id ?? (await createSharedList(lists, { name: "Killed", titles: titles(50) }));
  await log("editing until killed", { titlesNow: readSharedTitles(lists, listId).length });
  for (;;) {
    const syncing = lists.events.sync();
    for (let edit = 0; edit < 10; edit++) {
      const id = Math.floor(Math.random() * 400) + 1;
      const key = sharedItemKey(listId, "movie", id);
      if (Math.random() < 0.3) await removeSharedTitle(lists, key);
      else await addSharedTitle(lists, listId, titleAt(id));
    }
    await syncing.catch(() => undefined);
  }
}

/** After the kills: this phone, the server and a phone that starts empty must agree. */
export async function verifyAfterKill(log: Log) {
  const phone = await openPhone(KILLED_UID);
  const reader = await openPhone(`reader-${Date.now().toString(36)}`);
  try {
    const waiting = (await phone.lists.events.pendingEvents()).length;
    await phone.lists.events.sync();
    await phone.lists.events.sync();
    const { id: listId } = phone.lists.db.get<{ id: string }>(sql`SELECT id FROM lists LIMIT 1`);
    await inviteTo(listId, phone, reader);
    await reader.lists.events.sync();
    check(content(phone, listId) === content(reader, listId), "phone and server differ");
    check((await phone.lists.events.deadLetters()).length === 0, "an edit was refused");
    check((await phone.lists.events.pendingEvents()).length === 0, "an edit is still waiting");
    const [integrity] = phone.lists.db.all<{ integrity_check: string }>(sql`PRAGMA integrity_check`);
    check(integrity?.integrity_check === "ok", `damaged file: ${integrity?.integrity_check}`);
    await log("after being killed", { waitingAtStart: waiting, titles: readSharedTitles(phone.lists, listId).length, equal: true });
  } finally {
    await phone.release();
    await reader.release();
  }
  await deleteDatabaseAsync(`cinq-shared-${reader.lists.uid}.sqlite`);
}
