import { afterAll, beforeAll, expect, it, vi } from "vite-plus/test";
import type { FriendListsResponse, ReadListResponse } from "@cinq/api/contract";
import { setMovieWatched } from "@/data-access-layer/library/progress/watched-rows";
import { createWatchlist, deleteWatchlist, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { createWorld, movie, type SyncedPhone, type World } from "./world";

vi.mock("expo-sqlite", () => ({}));

let world: World;
let people = 0;
beforeAll(async () => void (world = await createWorld()), 30_000);
afterAll(() => world.close());

/** Ann has a list with two movies. Ben is a friend of Ann, and Sam is nobody. */
async function threePeople(sharing: Parameters<SyncedPhone["share"]>[1] = { visibility: "friends" }) {
  const nr = (people += 1);
  const [ann, ben, sam] = [await world.phone(`ann-${nr}`, "Ann"), await world.phone(`ben-${nr}`, "Ben"), await world.phone(`sam-${nr}`, "Sam")];
  const { id } = await createWatchlist({ db: ann.db, name: "Weekend", media: movie(1) });
  await toggleInList({ db: ann.db, media: movie(2), listId: id });
  await ann.share(id, sharing);
  await ann.sync();
  await world.befriend(ann, ben);
  return { ann, ben, sam, id };
}

const read = (who: SyncedPhone, owner: SyncedPhone, id: string, after = 0) =>
  who.call<ReadListResponse>(`/v1/lists/${owner.uid}/${id}?after=${after}`);
const overview = (who: SyncedPhone) => who.call<FriendListsResponse>("/v1/lists/friends").then((answer) => answer.lists);
const notFound = { status: 404 };
const watch = (phone: SyncedPhone, id: number, watched = true) => setMovieWatched({ db: phone.db, id, watched });

it("shows a list to those who may see it", async () => {
  const { ann, ben, sam, id } = await threePeople();
  const anyone = () => world.server.request(`/v1/lists/${ann.uid}/${id}`);

  expect(await read(ben, ann, id)).toMatchObject({
    list: { name: "Weekend", owner: { name: "Ann" } },
    items: [{ title: "Movie 1" }, { title: "Movie 2" }],
  });
  await expect(read(sam, ann, id)).rejects.toMatchObject(notFound);
  expect(await anyone()).toMatchObject(notFound);

  await ann.share(id, { visibility: "public" });
  await ann.sync();
  expect((await read(sam, ann, id)).items).toHaveLength(2);
  expect(await anyone()).toMatchObject({ status: 200 });

  await ann.share(id, { visibility: "private" });
  await ann.sync();
  for (const person of [ben, sam]) await expect(read(person, ann, id)).rejects.toMatchObject(notFound);
  expect(await anyone()).toMatchObject(notFound);
  expect(await overview(ben)).toEqual([]);
  await expect(ben.call(`/v1/lists/${ann.uid}/${id}/read`, { method: "PUT", body: { pinned: true } })).rejects.toMatchObject(notFound);
});

it("doesn't show who watched what, and not even that something happened", async () => {
  const { ann, ben, id } = await threePeople();
  await watch(ann, 1);
  await ann.sync();
  const first = await read(ben, ann, id);
  expect(first.items.map((item) => [item.status, item.status_at])).toEqual([[null, null], [null, null]]);
  await ben.call(`/v1/lists/${ann.uid}/${id}/read`, { method: "PUT", body: { seen: first.cursor } });

  await watch(ann, 2);
  await watch(ann, 1, false);
  await ann.sync();
  expect(await read(ben, ann, id, first.cursor)).toMatchObject({ items: [], removed: [], cursor: first.cursor });
  expect(await overview(ben)).toMatchObject([{ count: 2, changes: 0 }]);
});

it("shows every status once that is turned on, and takes it back when it is turned off", async () => {
  const { ann, ben, id } = await threePeople();
  await watch(ann, 1);
  await ann.sync();
  let { cursor } = await read(ben, ann, id);

  await ann.share(id, { show_status: true });
  // In the same request, after the switch.
  await watch(ann, 2);
  await ann.sync();
  const shown = await read(ben, ann, id, cursor);
  expect(shown.items.map((item) => [item.title, item.status]).sort()).toEqual([["Movie 1", "watched"], ["Movie 2", "watched"]]);
  cursor = shown.cursor;

  // And now the tick goes first.
  await watch(ann, 2, false);
  await ann.share(id, { show_status: false });
  await ann.sync();
  const hidden = await read(ben, ann, id, cursor);
  expect(hidden.items.map((item) => item.status)).toEqual([null, null]);
});

it("sends a tick that was made in the same request, before the switch was turned on", async () => {
  const { ann, ben, id } = await threePeople();
  const { cursor } = await read(ben, ann, id);
  await watch(ann, 1);
  await ann.share(id, { show_status: true });
  await ann.sync();
  expect((await read(ben, ann, id, cursor)).items).toMatchObject([{ title: "Movie 1", status: "watched" }]);
});

it("doesn't undo what a list did to its titles when one of them follows in the same request", async () => {
  const { ann, ben, id } = await threePeople();
  await watch(ann, 1);
  await ann.sync();
  const { cursor } = await read(ben, ann, id);
  const [list] = await ann.lists();
  const [title] = await ann.items();
  const event = (collectionId: string, key: string, row: object, type = "update") => ({
    eventId: crypto.randomUUID(),
    collectionId,
    type,
    key,
    payload: type === "delete" ? {} : row,
    timestamp: Date.now(),
  });
  // The title as it is already, as when an answer got lost.
  const again = event("list_items", title!.key, title!);
  await ann.call("/v1/sync", { method: "POST", body: [event("lists", id, { ...list, show_status: true }), again] });
  expect((await read(ben, ann, id, cursor)).items).toMatchObject([{ title: "Movie 1", status: "watched" }]);

  await ann.call("/v1/sync", { method: "POST", body: [event("lists", id, {}, "delete"), { ...again, eventId: "again" }] });
  expect(await world.stored(ann.uid)).toEqual({ lists: [], items: [] });
});

it("counts what is new since you last looked", async () => {
  const { ann, ben, id } = await threePeople({ visibility: "friends", show_status: true });
  expect(await overview(ben)).toMatchObject([{ owner: { name: "Ann" }, name: "Weekend", count: 2, changes: 2, pinned: false }]);
  const { cursor } = await read(ben, ann, id);
  const mark = (body: object) => ben.call(`/v1/lists/${ann.uid}/${id}/read`, { method: "PUT", body });
  await mark({ seen: cursor });
  await mark({ pinned: true });
  // From a second phone that is behind.
  await mark({ seen: 1 });
  expect(await overview(ben)).toMatchObject([{ changes: 0, pinned: true }]);

  await toggleInList({ db: ann.db, media: movie(1), listId: id });
  await toggleInList({ db: ann.db, media: movie(3), listId: id });
  await watch(ann, 2);
  await ann.sync();
  expect(await overview(ben)).toMatchObject([{ count: 2, changes: 3, pinned: true }]);
  expect(await read(ben, ann, id, cursor)).toMatchObject({
    items: [{ title: "Movie 3" }, { title: "Movie 2", status: "watched" }],
    removed: [`${id}/movie:1`],
  });
  await deleteWatchlist({ db: ann.db, id });
  await ann.sync();
  expect(await overview(ben)).toEqual([]);
  await expect(read(ben, ann, id)).rejects.toMatchObject(notFound);
});

it("reads a long list 50 at a time", async () => {
  const { ann, ben, id } = await threePeople();
  await ann.db.write(async (tx) => {
    for (let n = 3; n <= 120; n += 1) {
      await tx.run("list_items", "INSERT INTO list_items (key, list_id, media_type, tmdb_id, title, added_at) VALUES (?, ?, 'movie', ?, ?, ?)", [`${id}/movie:${n}`, id, n, `Movie ${n}`, n]);
    }
  });
  await ann.sync();
  const seen = new Set<string>();
  const sizes: number[] = [];
  for (let after = 0, more = true; more;) {
    const page = await read(ben, ann, id, after);
    for (const item of page.items) seen.add(item.key);
    sizes.push(page.items.length);
    after = page.cursor;
    more = page.hasMore;
  }
  expect(sizes).toEqual([50, 50, 20]);
  expect(seen.size).toBe(120);
});

it("lets one person in with an invite, once", async () => {
  const { ann, sam } = await threePeople();
  const eve = await world.phone(`eve-${people}`, "Eve");
  const { code } = await ann.call<{ code: string }>("/v1/friends/invites", { method: "POST" });
  const spoken = `${code.slice(0, 4).toLowerCase()}-${code.slice(4)}`;
  expect(await sam.call(`/v1/friends/invites/${spoken}`)).toMatchObject({ name: "Ann" });
  await expect(ann.call(`/v1/friends/invites/${code}/accept`, { method: "POST" })).rejects.toThrow("your own invite");

  const answers = await Promise.allSettled([sam, eve].map((who) => who.call(`/v1/friends/invites/${code}/accept`, { method: "POST" })));
  expect(answers.map((answer) => answer.status).sort()).toEqual(["fulfilled", "rejected"]);
  const { friends } = await ann.call<{ friends: { name: string }[] }>("/v1/friends");
  expect(friends).toHaveLength(2);

  const late = await ann.call<{ code: string }>("/v1/friends/invites", { method: "POST" });
  await world.server.query("UPDATE friend_invites SET expires_at = 1 WHERE code = ?", late.code);
  await expect(eve.call(`/v1/friends/invites/${late.code}`)).rejects.toMatchObject(notFound);
});

it("closes the lists for both when they stop being friends", async () => {
  const { ann, ben, id } = await threePeople();
  await createWatchlist({ db: ben.db, name: "Ben's", media: movie(5) });
  const [theirs] = await ben.lists();
  await ben.share(theirs!.id, { visibility: "friends" });
  await ben.sync();
  expect(await overview(ann)).toHaveLength(1);
  await ben.call(`/v1/friends/${ann.uid}`, { method: "DELETE" });
  expect([await overview(ann), await overview(ben)]).toEqual([[], []]);
  await expect(read(ben, ann, id)).rejects.toMatchObject(notFound);
  await expect(read(ann, ben, theirs!.id)).rejects.toMatchObject(notFound);
});

it("keeps nothing of a deleted account, and everything of the others", async () => {
  const { ann, ben, id } = await threePeople();
  const { cursor } = await read(ben, ann, id);
  await ben.call(`/v1/lists/${ann.uid}/${id}/read`, { method: "PUT", body: { seen: cursor } });
  await ann.call("/v1/friends/invites", { method: "POST" });
  await ann.call("/v1/account", { method: "DELETE" });
  const columns = { users: "uid", lists: "owner_uid", list_items: "owner_uid", friends: "uid", friend_invites: "uid", list_reads: "owner_uid" };
  for (const [table, column] of Object.entries(columns)) {
    expect(await world.server.query(`SELECT * FROM ${table} WHERE ${column} = ?`, ann.uid)).toEqual([]);
  }
  expect(await world.server.query("SELECT * FROM friends WHERE friend_uid = ?", ann.uid)).toEqual([]);
  expect(await world.server.query("SELECT * FROM users WHERE uid = ?", ben.uid)).toHaveLength(1);
});

it("can't be used to write in someone else's list", async () => {
  const { ann, ben, id } = await threePeople({ visibility: "public" });
  const event = {
    eventId: "forged",
    collectionId: "list_items",
    type: "insert",
    key: `${id}/movie:9`,
    payload: { ...(await ann.items())[0], key: `${id}/movie:9`, tmdb_id: 9, owner_uid: ann.uid },
    timestamp: Date.now(),
  };
  expect(await ben.call("/v1/sync", { method: "POST", body: [event] })).toMatchObject({ confirmed: [], failed: [{ eventId: "forged" }] });
  expect((await world.stored(ann.uid)).items).toHaveLength(2);
});

it("refuses more than 50 changes at once, and nonsense", async () => {
  const { ann } = await threePeople();
  const event = { eventId: "e", collectionId: "lists", type: "delete", key: "x", payload: {}, timestamp: 1 };
  await expect(ann.call("/v1/sync", { method: "POST", body: Array(51).fill(event) })).rejects.toMatchObject({ status: 413 });
  await expect(ann.call("/v1/sync", { method: "POST", body: { nonsense: true } })).rejects.toMatchObject({ status: 400 });
  await expect(ann.call("/v1/sync?since=abc")).rejects.toMatchObject({ status: 400 });
});

it("stays cheap to look at with 50 friends who have 200 titles each", async () => {
  const me = await world.phone("popular");
  const numbers = (count: number) => `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${count})`;
  const { query } = world.server;
  await query(`${numbers(50)} INSERT INTO users SELECT 'pal-' || i, 'Pal ' || i, 'x', 201 FROM n`);
  await query(`${numbers(50)} INSERT INTO friends SELECT 'popular', 'pal-' || i, 1 FROM n`);
  await query(
    `${numbers(50)} INSERT INTO lists (owner_uid, id, visibility, show_status, created_at, edited, is_deleted, seq, item_count)
     SELECT 'pal-' || i, 'watchlist', 'friends', 0, 0, '{}', 0, 1, 200 FROM n`,
  );
  await query(
    `${numbers(200)} INSERT INTO list_items (owner_uid, key, list_id, media_type, tmdb_id, title, added_at, edited, is_deleted, seq, shared_seq)
     SELECT u.uid, 'watchlist/movie:' || i, 'watchlist', 'movie', i, 'Movie', 0, '{}', 0, i + 1, i + 1 FROM users u, n WHERE u.uid LIKE 'pal-%'`,
  );
  // They have read all but the last two titles.
  await query("INSERT INTO list_reads SELECT 'popular', uid, 'watchlist', 199, NULL FROM users WHERE uid LIKE 'pal-%'");
  const lists = await overview(me);
  expect(lists).toHaveLength(50);
  expect(lists[0]).toMatchObject({ count: 200, changes: 2 });
  expect(me.requests.at(-1)!.cost.read).toBeLessThan(600);
});
