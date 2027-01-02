import type { FriendList } from "@cinq/api/contract";
import { afterAll, beforeAll, expect, it, vi } from "vite-plus/test";
import {
  acceptInvite,
  createInvite,
  markList,
  readFriendLists,
  readFriends,
  readInvite,
  readSharedList,
  removeFriend,
} from "@/data-access-layer/friends/friends-api";
import { showInviteCode, sortFriendLists, toInviteCode } from "@/data-access-layer/friends/friend-lists";
import { syncLists } from "@/data-access-layer/library/account/sync-lists";
import { readLibrary } from "@/data-access-layer/library/library";
import { setMovieWatched } from "@/data-access-layer/library/progress/watched-rows";
import { createWatchlist, shareWatchlist, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { createWorld, movie, type SyncedPhone, type World } from "./world";

vi.mock("expo-sqlite", () => ({}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));

/** Whose phone the app's own requests come from. */
let holder: SyncedPhone;
vi.mock("@/data-access-layer/api/client", () => {
  const call =
    (method: string) =>
    (path: string, { params = {}, body }: { params?: Record<string, string | number>; body?: unknown } = {}) => {
      const query = new URLSearchParams(Object.entries(params).flatMap(([key, value]) => (value === "" ? [] : [[key, String(value)]])));
      return holder.call(`${path}?${query}`, { method, body });
    };
  return { apiGet: call("GET"), apiPut: call("PUT"), apiDelete: call("DELETE"), apiPost: (path: string, body: unknown) => call("POST")(path, { body }) };
});
const on = <T,>(phone: SyncedPhone, run: () => Promise<T>) => {
  holder = phone;
  return run();
};

let world: World;
let people = 0;
beforeAll(async () => void (world = await createWorld()), 30_000);
afterAll(() => world.close());

/** Ann shares a list with Ben, who got there with a code. */
async function annAndBen({ show_status = true } = {}) {
  const nr = (people += 1);
  const [ann, ben] = [await world.phone(`ann-${nr}`, "Ann"), await world.phone(`ben-${nr}`, "Ben")];
  const { code } = await on(ann, createInvite);
  await on(ben, () => acceptInvite(toInviteCode(showInviteCode(code).toLowerCase())!));
  const { id } = await createWatchlist({ db: ann.db, name: "Weekend", media: movie(1) });
  await shareWatchlist({ db: ann.db, id, visibility: "friends", show_status });
  await syncLists(ann.db);
  return { ann, ben, id, ref: { uid: ann.uid, listId: id } };
}
const overview = (phone: SyncedPhone) => on(phone, () => readFriendLists("")).then((page) => page.lists);

it("makes friends with a code, and ends it for both", async () => {
  const [ann, ben] = [await world.phone("ann", "Ann"), await world.phone("ben", "Ben")];
  const { code } = await on(ann, createInvite);
  expect(await on(ben, () => readInvite(code))).toEqual({ uid: "ann", name: "Ann" });
  expect(await on(ben, () => acceptInvite(code))).toEqual({ uid: "ann", name: "Ann" });
  await expect(on(ben, () => readInvite(code))).rejects.toMatchObject({ isNotFound: true });
  expect(await on(ann, readFriends)).toEqual([{ uid: "ben", name: "Ben" }]);
  await on(ann, () => removeFriend("ben"));
  expect(await on(ben, readFriends)).toEqual([]);
});

it("shares a list, and takes it back", async () => {
  const { ann, ben, id, ref } = await annAndBen();
  expect((await readLibrary(ann.db)).sharing).toEqual(new Map([[id, { visibility: "friends", show_status: true }]]));
  expect(await overview(ben)).toMatchObject([{ owner: { name: "Ann" }, name: "Weekend", count: 1, changes: 1 }]);

  await shareWatchlist({ db: ann.db, id, visibility: "private", show_status: false });
  await syncLists(ann.db);
  expect((await readLibrary(ann.db)).sharing.size).toBe(0);
  expect(await overview(ben)).toEqual([]);
  await expect(on(ben, () => readSharedList(ref))).rejects.toMatchObject({ isNotFound: true });
});

it("can share the list that everybody starts with, before anything is in it", async () => {
  const { ann, ben } = await annAndBen();
  await shareWatchlist({ db: ann.db, id: "watchlist", visibility: "friends", show_status: false });
  await syncLists(ann.db);
  expect(await overview(ben)).toMatchObject([{ name: null, count: 0, changes: 0 }, { name: "Weekend" }]);
});

it("only asks for what changed, and knows what is new", async () => {
  const { ann, ben, id, ref } = await annAndBen();
  for (const n of [2, 3]) await toggleInList({ db: ann.db, media: movie(n), listId: id });
  await syncLists(ann.db);
  const first = await on(ben, () => readSharedList(ref));
  expect(first.items.map((item) => item.title)).toEqual(["Movie 3", "Movie 2", "Movie 1"]);
  expect(first.reader).toEqual({ seen: 0, pinned: false });
  await on(ben, () => markList({ ...ref, seen: first.cursor }));

  await toggleInList({ db: ann.db, media: movie(4), listId: id });
  await toggleInList({ db: ann.db, media: movie(2), listId: id });
  await setMovieWatched({ db: ann.db, id: 1, watched: true });
  await syncLists(ann.db);
  const second = await on(ben, () => readSharedList(ref, first));
  const isNew = second.items.filter((item) => item.seq > second.reader.seen).map((item) => [item.title, item.status]);
  expect(isNew.sort()).toEqual([["Movie 1", "watched"], ["Movie 4", null]]);
  expect(second.items.at(-1)!.title).toBe("Movie 3");
  // The same as for who gets all of it now.
  expect(await on(ben, () => readSharedList(ref))).toEqual(second);
  // And once nothing changed, it stays what it is.
  expect(await on(ben, () => readSharedList(ref, second))).toEqual(second);
});

it("takes what somebody watched away again when they stop showing it", async () => {
  const { ann, ben, id, ref } = await annAndBen();
  await setMovieWatched({ db: ann.db, id: 1, watched: true });
  await syncLists(ann.db);
  const shown = await on(ben, () => readSharedList(ref));
  expect(shown.items).toMatchObject([{ status: "watched" }]);
  await shareWatchlist({ db: ann.db, id, visibility: "friends", show_status: false });
  await syncLists(ann.db);
  expect((await on(ben, () => readSharedList(ref, shown))).items).toMatchObject([{ status: null, status_at: null }]);
});

it("gets a long list 50 titles at a time", async () => {
  const { ann, ben, id, ref } = await annAndBen();
  await ann.db.write(async (tx) => {
    for (let n = 2; n <= 120; n += 1) {
      await tx.run("list_items", "INSERT INTO list_items (key, list_id, media_type, tmdb_id, title, added_at) VALUES (?, ?, 'movie', ?, ?, ?)", [`${id}/movie:${n}`, id, n, `Movie ${n}`, n]);
    }
  });
  await syncLists(ann.db);
  const before = ben.requests.length;
  expect((await on(ben, () => readSharedList(ref))).items).toHaveLength(120);
  expect(ben.requests.length - before).toBe(3);
});

it("keeps a shared list shared when its owner signs in on a second phone", async () => {
  const { ann, ben, id } = await annAndBen();
  const second = await world.phone(ann.uid, "Ann");
  // It had a list with the same id of its own, which nobody chose to share or not.
  await second.db.write((tx) => tx.run("lists", "INSERT INTO lists VALUES (?, 'Weekend', 'private', 0, 5)", [id]));
  await syncLists(second.db);
  await syncLists(ann.db);
  expect((await readLibrary(second.db)).sharing.get(id)).toEqual({ visibility: "friends", show_status: true });
  expect(await overview(ben)).toHaveLength(1);
});

it("has every pinned list on the first page, also with more friends than fit on it", async () => {
  const me = await world.phone("popular");
  const numbers = `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 60)`;
  const { query } = world.server;
  await query(`${numbers} INSERT INTO users SELECT printf('pal-%02d', i), 'Pal ' || i, 'x', 1 FROM n`);
  await query(`${numbers} INSERT INTO friends SELECT 'popular', printf('pal-%02d', i), 1 FROM n UNION ALL SELECT printf('pal-%02d', i), 'popular', 1 FROM n`);
  await query(
    `${numbers} INSERT INTO lists (owner_uid, id, visibility, show_status, created_at, edited, is_deleted, seq, item_count)
     SELECT printf('pal-%02d', i), 'watchlist', 'friends', 0, 0, '{}', 0, 1, 3 FROM n`,
  );
  await on(me, () => markList({ uid: "pal-59", listId: "watchlist", pinned: true }));
  // Not a friend any more. Nobody else's pins either.
  await query("INSERT INTO list_reads VALUES ('popular', 'stranger', 'watchlist', 0, 1), ('pal-01', 'pal-58', 'watchlist', 0, 1)");

  const first = await on(me, () => readFriendLists(""));
  expect(first.lists).toHaveLength(51);
  const second = await on(me, () => readFriendLists(first.next!));
  expect(second).toMatchObject({ next: null });
  const all = sortFriendLists([...first.lists, ...second.lists]);
  expect(all).toHaveLength(60);
  expect(all[0]).toMatchObject({ owner: { uid: "pal-59" }, pinned: true });
});

it("puts pinned lists first, then those with something new, then by friend", () => {
  const list = (name: string, changes: number, pinned = false): FriendList => ({ owner: { uid: name, name }, id: "x", name: null, count: 1, changes, pinned });
  const sorted = sortFriendLists([list("Cleo", 0), list("Dan", 2), list("Ben", 0), list("Eve", 0, true), list("Ann", 1)]);
  expect(sorted.map((each) => each.owner.name)).toEqual(["Eve", "Ann", "Dan", "Ben", "Cleo"]);
});

it("reads a code the way people type it, and nothing else", () => {
  expect(toInviteCode(" abcd-2345 ")).toBe("ABCD2345");
  expect(toInviteCode("abcd 2345")).toBe("ABCD2345");
  for (const text of ["", "ABCD-234", "ABCD-23456", "ABCD-23/5", "ABCD0123"]) expect(toInviteCode(text)).toBeNull();
});
