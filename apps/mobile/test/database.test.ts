import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { createLibraryCollections } from "@/data-access-layer/library/database/collections";
import { readLibrary } from "@/data-access-layer/library/library";
import { setEpisodeWatched, setMovieWatched, setSeasonWatched } from "@/data-access-layer/library/progress/watched-rows";
import { createWatchlist, deleteWatchlist, mergeLibrary, renameWatchlist, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { openPhone, type Phone } from "./fake-sqlite";

let phone: Phone;
beforeEach(async () => void (phone = await openPhone()));
afterEach(() => phone.close());

const tick = (episode: number, watched = true, showId = 5) =>
  setEpisodeWatched({ db: phone.db, showId, season: 1, episode, watched });
const heat = { id: 949, media_type: "movie" as const, title: "Heat", poster_path: null, backdrop_path: null };
const nothing = { lists: [], items: [], watched_episodes: [], watched_movies: [], muted_titles: [] };
const episodes = (count: number, show_id = 5) =>
  Array.from({ length: count }, (_, index) => ({ show_id, season: 1, episode: index + 1, watched_at: index }));

it("loses nothing when changes overlap", async () => {
  await tick(9);
  await Promise.all([...[1, 2, 3, 4].map((episode) => tick(episode)), tick(9, false)]);
  expect((await phone.db.rows("watched_episodes")).map((row) => row.episode)).toEqual([1, 2, 3, 4]);
});

it("stores all of a change or nothing, and goes on after a failure", async () => {
  const failing = phone.db.write(async (tx) => {
    await tx.insert("lists", [{ id: "half", name: "Half", visibility: "private", show_status: false, created_at: 1 }]);
    // Not there yet for who reads meanwhile.
    expect(await phone.db.rows("lists")).toEqual([]);
    throw new Error("no space");
  });
  await expect(failing).rejects.toThrow("no space");
  expect(await phone.db.rows("lists")).toEqual([]);
  await createWatchlist({ db: phone.db, name: "Next" });
  expect(await phone.db.rows("lists")).toHaveLength(1);
});

it("has everything, and is the same library, after a restart", async () => {
  const { id } = phone.db;
  await tick(1);
  await createWatchlist({ db: phone.db, name: "Weekend", media: heat });
  await phone.restart();
  expect(phone.db.id).toBe(id);
  expect(await phone.db.rows("watched_episodes")).toHaveLength(1);
  expect(await phone.db.rows("list_items")).toHaveLength(1);
  expect(await phone.db.events.pendingEvents()).toHaveLength(2);
});

it("records what changes in the lists for our server, and nothing else", async () => {
  const { db } = phone;
  const { id } = await createWatchlist({ db, name: "Weekend", media: heat });
  await setMovieWatched({ db, id: heat.id, watched: true });
  await tick(1);
  await renameWatchlist({ db, id, name: "Sunday" });
  await toggleInList({ db, media: heat, listId: id });
  await deleteWatchlist({ db, id });
  const recorded = (await db.events.pendingEvents()).map(({ collectionId, type, payload }) => [
    collectionId,
    type,
    payload.status ?? payload.name ?? null,
  ]);
  expect(recorded).toEqual([
    ["lists", "insert", "Weekend"],
    ["list_items", "insert", null],
    ["list_items", "update", "watched"],
    ["lists", "update", "Sunday"],
    ["list_items", "delete", "watched"],
    ["lists", "delete", "Sunday"],
  ]);
});

it("records nothing of a change that failed", async () => {
  const failing = phone.db.write(async (tx) => {
    await tx.insert("lists", [{ id: "half", name: "Half", visibility: "private", show_status: false, created_at: 1 }]);
    throw new Error("no space");
  });
  await expect(failing).rejects.toThrow("no space");
  expect(await phone.db.events.pendingEvents()).toEqual([]);
});

it("keeps text as it was typed", async () => {
  const name = `"Ann's" \\ list\n🎬 1e3 {"a":1}`;
  await createWatchlist({ db: phone.db, name });
  expect((await readLibrary(phone.db)).lists).toMatchObject([{ name }]);
});

it("keeps the collections the same as the tables, and reads only the show that changed", async () => {
  await mergeLibrary({ db: phone.db, incoming: { ...nothing, watched_episodes: [...episodes(50, 1), ...episodes(50, 2)] } });
  const collections = createLibraryCollections(phone.db);
  const { watched_episodes, lists } = collections;
  await Promise.all(Object.values(collections).map((collection) => collection.preload()));
  const same = async () => {
    const inTable = await phone.db.rows("watched_episodes");
    const key = (row: { show_id: number; episode: number }) => row.show_id * 1000 + row.episode;
    expect(watched_episodes.toArray.toSorted((a, b) => key(a) - key(b))).toMatchObject(inTable);
    return watched_episodes.size;
  };
  expect(await same()).toBe(100);

  const read = vi.spyOn(phone.db, "rows");
  await tick(60, true, 2);
  await tick(1, false, 2);
  const reads = read.mock.calls.filter(([table]) => table === "watched_episodes").map(([, , params]) => params);
  expect(reads).toEqual([["[2]"], ["[2]"]]);
  read.mockRestore();
  expect(await same()).toBe(100);
  await setSeasonWatched({ db: phone.db, showId: 1, season: 1, today: "2026-12-25", watched: false });
  expect(await same()).toBe(50);

  const list = await createWatchlist({ db: phone.db, name: "Weekend" });
  expect(lists.toArray).toMatchObject([list]);
  await Promise.all(Object.values(collections).map((collection) => collection.cleanup()));
});

it("stays quick with 12,000 watched episodes", async () => {
  const watched_episodes = Array.from({ length: 120 }, (_, show) => episodes(100, show + 1)).flat();
  await mergeLibrary({ db: phone.db, incoming: { ...nothing, watched_episodes } });
  const { watched_episodes: collection } = createLibraryCollections(phone.db);
  await collection.preload();
  const started = performance.now();
  for (let episode = 101; episode <= 110; episode += 1) await tick(episode, true, 7);
  expect(performance.now() - started).toBeLessThan(1000);
  expect(collection.size).toBe(12_010);
  await collection.cleanup();
});
