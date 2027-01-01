import { BackendMismatchError } from "event-sourced-sqlite";
import { afterAll, beforeAll, expect, it, vi } from "vite-plus/test";
import { DEFAULT_LIST_ID } from "@/data-access-layer/library/lists";
import { setEpisodeWatched, setMovieWatched } from "@/data-access-layer/library/progress/watched-rows";
import { createWatchlist, deleteWatchlist, mergeLibrary, renameWatchlist, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { createWorld, movie, settle, type SyncedPhone, type World } from "./world";

vi.mock("expo-sqlite", () => ({}));

let world: World;
let people = 0;
beforeAll(async () => void (world = await createWorld()), 30_000);
afterAll(() => world.close());

const nothing = { lists: [], items: [], watched_episodes: [], watched_movies: [], muted_titles: [] };

/** One person with two phones, and a list with two movies on both of them. */
async function twoPhones() {
  const uid = `person-${(people += 1)}`;
  const a = await world.phone(uid);
  const b = await world.phone(uid);
  const { id } = await createWatchlist({ db: a.db, name: "Weekend", media: movie(1) });
  await toggleInList({ db: a.db, media: movie(2), listId: id });
  await a.sync();
  await b.sync();
  return { uid, a, b, id };
}

const expectSame = (uid: string, ...phones: SyncedPhone[]) => world.expectSame(uid, ...phones);
const titles = async (phone: SyncedPhone) => (await phone.items()).map((item) => item.title);
const inList = (phone: SyncedPhone, tmdbId: number) => phone.items().then((all) => all.find((item) => item.tmdb_id === tmdbId));
const watch = (phone: SyncedPhone, id: number, watched = true) => setMovieWatched({ db: phone.db, id, watched });

it("brings lists and ticks to the other phone, and sends nothing back", async () => {
  const { uid, a, b } = await twoPhones();
  await watch(a, 1);
  await settle(a, b);
  expect(await inList(b, 1)).toMatchObject({ status: "watched" });
  expect(b.requests.filter((request) => request.path.startsWith("POST"))).toEqual([]);
  await expectSame(uid, a, b);
});

it("keeps what both phones did while they were offline", async () => {
  const { uid, a, b, id } = await twoPhones();
  await renameWatchlist({ db: a.db, id, name: "Sunday" });
  await toggleInList({ db: a.db, media: movie(3), listId: id });
  await b.share(id, { visibility: "friends" });
  await watch(b, 1);
  await settle(b, a);
  expect(await a.lists()).toMatchObject([{ name: "Sunday", visibility: "friends" }]);
  expect(await titles(a)).toEqual(["Movie 1", "Movie 2", "Movie 3"]);
  expect(await inList(a, 1)).toMatchObject({ status: "watched" });
  await expectSame(uid, a, b);
});

it("does everything once when the answer gets lost", async () => {
  const { uid, a, b, id } = await twoPhones();
  await toggleInList({ db: a.db, media: movie(3), listId: id });
  await watch(a, 1);
  a.settings.loseAnswers = 1;
  await expect(a.sync()).rejects.toThrow("Network request failed");
  const before = await world.stored(uid);
  expect(before.items).toHaveLength(3);
  // Meanwhile the other phone goes on with the same title.
  await b.sync();
  await watch(b, 1, false);
  await b.sync();
  await settle(a, b);
  expect(await inList(a, 1)).toMatchObject({ status: null });
  await expectSame(uid, a, b);
});

it("sends again without a trace when nothing happened in between", async () => {
  const { uid, a, id } = await twoPhones();
  await renameWatchlist({ db: a.db, id, name: "Sunday" });
  a.settings.loseAnswers = 1;
  await expect(a.sync()).rejects.toThrow();
  const before = await world.stored(uid);
  await settle(a);
  expect(await world.stored(uid)).toEqual(before);
});

it("has one title when both phones added it, with the earliest time", async () => {
  const { uid, a, b, id } = await twoPhones();
  await toggleInList({ db: a.db, media: movie(3), listId: id });
  await new Promise((resolve) => setTimeout(resolve, 5));
  await watch(b, 3);
  await toggleInList({ db: b.db, media: movie(3), listId: id });
  const { added_at } = (await inList(a, 3))!;
  await settle(b, a);
  expect(await inList(b, 3)).toMatchObject({ added_at, status: "watched" });
  await expectSame(uid, a, b);
});

it("has one default list when both phones made it", async () => {
  const uid = `person-${(people += 1)}`;
  const [a, b] = [await world.phone(uid), await world.phone(uid)];
  await toggleInList({ db: a.db, media: movie(1), listId: DEFAULT_LIST_ID });
  await toggleInList({ db: b.db, media: movie(2), listId: DEFAULT_LIST_ID });
  await settle(a, b);
  expect(await a.lists()).toHaveLength(1);
  expect(await titles(b)).toEqual(["Movie 1", "Movie 2"]);
  await expectSame(uid, a, b);
});

it("doesn't bring back a title because it was ticked on the other phone", async () => {
  const { uid, a, b, id } = await twoPhones();
  await toggleInList({ db: a.db, media: movie(1), listId: id });
  await new Promise((resolve) => setTimeout(resolve, 5));
  await watch(b, 1);
  await settle(a, b);
  expect(await titles(b)).toEqual(["Movie 2"]);
  await expectSame(uid, a, b);
  // But adding it again does.
  await toggleInList({ db: b.db, media: movie(1), listId: id });
  await settle(b, a);
  expect(await titles(a)).toEqual(["Movie 1", "Movie 2"]);
  await expectSame(uid, a, b);
});

it("deletes a list for good while the other phone was adding to it", async () => {
  const { uid, a, b, id } = await twoPhones();
  await toggleInList({ db: b.db, media: movie(3), listId: id });
  await watch(b, 1);
  await deleteWatchlist({ db: a.db, id });
  await settle(a, b);
  expect(await b.lists()).toEqual([]);
  expect(await b.items()).toEqual([]);
  await expectSame(uid, a, b);
});

it("deletes titles that the phone which deleted the list had never seen", async () => {
  const { uid, a, b, id } = await twoPhones();
  await toggleInList({ db: b.db, media: movie(3), listId: id });
  await deleteWatchlist({ db: a.db, id });
  await settle(b, a);
  expect(await b.items()).toEqual([]);
  await expectSame(uid, a, b);
});

it("gets along with a clock that is a day behind", async () => {
  const { uid, a, b, id } = await twoPhones();
  a.settings.clockMs = -86_400_000;
  await watch(b, 1);
  await settle(b, a);
  await watch(a, 1, false);
  await renameWatchlist({ db: a.db, id, name: "One" });
  await a.sync();
  await watch(a, 1);
  await renameWatchlist({ db: a.db, id, name: "Two" });
  await settle(a, b);
  expect(await b.lists()).toMatchObject([{ name: "Two" }]);
  expect(await inList(b, 1)).toMatchObject({ status: "watched" });
  await expectSame(uid, a, b);
});

it("isn't ruled forever by a clock that is a year ahead", async () => {
  const { uid, a, b, id } = await twoPhones();
  a.settings.clockMs = 365 * 86_400_000;
  await renameWatchlist({ db: a.db, id, name: "From the future" });
  await a.sync();
  await new Promise((resolve) => setTimeout(resolve, 5));
  // Without having seen the other name.
  await renameWatchlist({ db: b.db, id, name: "Now" });
  await settle(b, a);
  expect(await a.lists()).toMatchObject([{ name: "Now" }]);
  await expectSame(uid, a, b);
});

it("syncs three phones at the same moment", async () => {
  const { uid, a, b, id } = await twoPhones();
  const c = await world.phone(uid);
  await c.sync();
  await Promise.all([a, b, c].map((phone, index) => toggleInList({ db: phone.db, media: movie(10 + index), listId: id })));
  await Promise.all([a.sync(), b.sync(), c.sync()]);
  await settle(a, b, c);
  expect(await titles(a)).toHaveLength(5);
  await expectSame(uid, a, b, c);
});

it("doesn't mix up two accounts on one phone", async () => {
  const { a, id } = await twoPhones();
  await renameWatchlist({ db: a.db, id, name: "Private thoughts" });
  a.settings.token = await world.server.signIn("someone-else");
  await expect(a.sync()).rejects.toThrow(BackendMismatchError);
  expect(await world.stored("someone-else")).toEqual({ lists: [], items: [] });
  expect(await a.db.events.pendingEvents()).toHaveLength(1);
});

it("doesn't bring back a deleted account from the other phone", async () => {
  const { uid, a, b, id } = await twoPhones();
  await a.call("/v1/account", { method: "DELETE" });
  await renameWatchlist({ db: b.db, id, name: "Still here" });
  await expect(b.sync()).rejects.toThrow(BackendMismatchError);
  expect(await world.stored(uid)).toEqual({ lists: [], items: [] });
  // The phone keeps its lists.
  expect(await b.lists()).toMatchObject([{ name: "Still here" }]);
});

/** The limit of not syncing episodes. People who track shows on two phones need Trakt on both. */
it("says less about a show once a phone that knows less about it ticks an episode", async () => {
  const { a, b, id } = await twoPhones();
  const show = { ...movie(7), media_type: "tv" as const, name: "Show" };
  await toggleInList({ db: a.db, media: show, listId: id });
  await a.db.write((tx) => tx.run("list_items", "UPDATE list_items SET status = 'watched', status_at = 1 WHERE tmdb_id = 7"));
  await settle(a, b);
  expect(await inList(b, 7)).toMatchObject({ status: "watched" });
  await setEpisodeWatched({ db: b.db, showId: 7, season: 1, episode: 1, watched: true });
  await settle(b, a);
  expect(await inList(a, 7)).toMatchObject({ status: "watching" });
});

it("stores the rest when one change can't be stored", async () => {
  const { uid, a, id } = await twoPhones();
  await renameWatchlist({ db: a.db, id, name: "Sunday" });
  await a.db.write((tx) =>
    tx.run("lists", "INSERT INTO lists VALUES ('long', ?, 'private', 0, 1)", ["x".repeat(300)]),
  );
  await toggleInList({ db: a.db, media: movie(3), listId: id });
  await a.sync();
  const stored = await world.stored(uid);
  expect(stored.lists).toMatchObject([{ name: "Sunday" }]);
  expect(stored.items).toHaveLength(3);
  expect(await a.db.events.deadLetters()).toMatchObject([{ message: "That name is too long" }]);
});

it("takes a library of 1,000 titles, and deletes it again", async () => {
  const uid = `person-${(people += 1)}`;
  const [a, b] = [await world.phone(uid), await world.phone(uid)];
  const items = Array.from({ length: 1000 }, (_, index) => ({
    ...movie(index + 1),
    key: `big/movie:${index + 1}`,
    list_id: "big",
    release_date: "1999-03-30",
    vote_average: 8,
    added_at: index,
  }));
  const report = async (what: string, work: () => Promise<unknown>, phone: SyncedPhone) => {
    phone.requests.length = 0;
    const start = performance.now();
    await work();
    const total = (pick: (cost: SyncedPhone["requests"][number]["cost"]) => number) =>
      phone.requests.reduce((sum, { cost }) => sum + pick(cost), 0);
    console.log(
      `${what}: ${phone.requests.length} requests, ${total((c) => c.read)} rows read, ${total((c) => c.written)} written, ${Math.round(performance.now() - start)} ms`,
    );
  };
  await mergeLibrary({ db: a.db, incoming: { ...nothing, lists: [{ id: "big", name: "Big", created_at: 1 }], items } });
  await report("send 1,000", a.sync, a);
  await report("get 1,000", b.sync, b);
  expect(await b.items()).toHaveLength(1000);
  await watch(b, 1);
  await report("send 1 tick", b.sync, b);
  await report("get 1 tick", a.sync, a);
  await report("nothing new", a.sync, a);
  await expectSame(uid, a, b);
  await deleteWatchlist({ db: a.db, id: "big" });
  await report("delete all", a.sync, a);
  await report("hear of it", b.sync, b);
  await settle(a, b);
  expect(await b.items()).toEqual([]);
  await expectSame(uid, a, b);
}, 60_000);
