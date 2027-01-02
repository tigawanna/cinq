import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vite-plus/test";
import { syncLists, syncWithAccount } from "@/data-access-layer/library/account/sync-lists";
import { readLibrary } from "@/data-access-layer/library/library";
import { readMovies, readShowProgress } from "@/data-access-layer/library/progress/progress-rows";
import { setEpisodeWatched, setMovieWatched } from "@/data-access-layer/library/progress/watched-rows";
import { createWatchlist, renameWatchlist, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { forgetAccount, useAccount } from "@/store/account-store";
import { createWorld, movie, type SyncedPhone, type World } from "./world";

vi.mock("expo-sqlite", () => ({}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));

const TODAY = "2027-01-02";
let world: World;
let people = 0;
const person = () => `owner-${(people += 1)}@example.com`;
beforeAll(async () => void (world = await createWorld()), 30_000);
afterAll(() => world.close());
beforeEach(() => forgetAccount());

const settle = async (...phones: SyncedPhone[]) => {
  for (let round = 0; round < 3; round += 1) for (const phone of phones) await syncLists(phone.db);
};
const watch = (phone: SyncedPhone, id: number, watched = true) => setMovieWatched({ db: phone.db, id, watched });
const isWatched = async (phone: SyncedPhone, id: number) =>
  readMovies(await readLibrary(phone.db), TODAY).find((each) => each.id === id)?.is_watched;
const titles = async (phone: SyncedPhone) => (await phone.items()).map((item) => item.title);

/** One person with two phones, and a list with a movie on both of them. */
async function twoPhones() {
  const uid = person();
  const [a, b] = [await world.phone(uid), await world.phone(uid)];
  const { id } = await createWatchlist({ db: a.db, name: "Weekend", media: movie(1) });
  await settle(a, b);
  return { uid, a, b, id };
}

const show = { ...movie(7, "Show"), media_type: "tv" as const };
/** TMDB's episodes of it, one a day, and nothing more will come. */
const addEpisodes = ({ db }: SyncedPhone, dates: string[]) =>
  db.write(async (tx) => {
    const episodes = dates.map((air_date, index) => ({ episode: index + 1, name: "", air_date, runtime: null }));
    await tx.put("catalogue_titles", [
      {
        ...{ media_type: "tv", tmdb_id: 7, title: "Show", poster_path: null, backdrop_path: null, vote_average: null },
        ...{ status: "Ended", first_date: dates[0]!, theatrical_date: null, theatrical_country: null, digital_date: null },
        ...{ digital_country: null, region: "US", refreshed_at: 1, refresh_after: 1 },
      },
    ]);
    await tx.put("catalogue_seasons", [
      { show_id: 7, season: 1, name: "", episode_count: dates.length, air_date: dates[0]!, is_loaded: true, episodes },
    ]);
  });

it("shows a movie as watched that was ticked on the other phone, and takes it back", async () => {
  const { uid, a, b } = await twoPhones();
  await watch(a, 1);
  await settle(a, b);
  expect(await isWatched(b, 1)).toBe(true);
  // It isn't this phone's own history, so Trakt doesn't get it from here as well.
  expect(await b.db.rows("watched_movies")).toEqual([]);

  await watch(b, 1, false);
  await settle(b, a);
  expect(await isWatched(b, 1)).toBe(false);
  expect(await isWatched(a, 1)).toBe(false);
  await world.expectSame(uid, a, b);
});

it("keeps what you watched when the other phone removes the movie and adds it again", async () => {
  const { uid, a, b, id } = await twoPhones();
  await watch(a, 1);
  await settle(a, b);
  await toggleInList({ db: b.db, media: movie(1), listId: id });
  await settle(b);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await toggleInList({ db: b.db, media: movie(1), listId: id });
  await settle(b, a);
  expect(await isWatched(a, 1)).toBe(true);
  expect(await isWatched(b, 1)).toBe(true);
  await world.expectSame(uid, a, b);
});

it("knows on the other phone that a show is finished, and keeps it that way", async () => {
  const { uid, a, b, id } = await twoPhones();
  await toggleInList({ db: a.db, media: show, listId: id });
  for (const phone of [a, b]) await addEpisodes(phone, ["2026-01-01", "2026-01-02"]);
  for (const episode of [1, 2]) await setEpisodeWatched({ db: a.db, showId: 7, season: 1, episode, watched: true });
  await settle(a, b);
  const progress = async (phone: SyncedPhone) => readShowProgress(await readLibrary(phone.db), TODAY)[0];
  expect(await progress(b)).toMatchObject({ state: "finished", watched: 2, aired: 2 });

  // This phone only knows of the one episode that is ticked here now.
  await setEpisodeWatched({ db: b.db, showId: 7, season: 1, episode: 1, watched: true });
  await settle(b, a);
  expect(await progress(a)).toMatchObject({ state: "finished" });
  expect(await progress(b)).toMatchObject({ state: "finished" });
  await world.expectSame(uid, a, b);
});

it("has a new episode of a show that the other phone had finished", async () => {
  const { a, b, id } = await twoPhones();
  await toggleInList({ db: a.db, media: show, listId: id });
  await addEpisodes(a, ["2026-01-01"]);
  await setEpisodeWatched({ db: a.db, showId: 7, season: 1, episode: 1, watched: true });
  await settle(a, b);
  const { status_at } = (await b.items()).find((item) => item.tmdb_id === 7)!;
  const later = new Date(status_at! + 3 * 86_400_000).toISOString().slice(0, 10);
  await addEpisodes(b, ["2026-01-01", later]);
  const [progress] = readShowProgress(await readLibrary(b.db), later);
  expect(progress).toMatchObject({ state: "ready", episode: 2, watched: 1, aired: 2 });
});

it("gives the lists of another account to a new one, and leaves the first as it was", async () => {
  const { uid, a, b } = await twoPhones();
  await watch(a, 1);
  await settle(a, b);
  const first = await world.stored(uid);
  const other = person();
  await a.signIn(other);
  await expect(syncLists(a.db)).rejects.toThrow();
  expect(await world.stored(other)).toEqual({ lists: [], items: [] });

  await a.signIn(other, { joins: true });
  await settle(a);
  await world.expectSame(other, a);
  expect(await titles(a)).toEqual(["Movie 1"]);
  expect(await isWatched(a, 1)).toBe(true);
  expect(await world.stored(uid)).toEqual(first);
  // From now on it is an ordinary phone of that account.
  const c = await world.phone(other);
  await settle(c);
  await renameWatchlist({ db: c.db, id: (await c.lists())[0]!.id, name: "Ours" });
  await settle(c, a);
  expect(await a.lists()).toMatchObject([{ name: "Ours" }]);
});

it("puts the lists next to what the other account has, and loses nothing of either", async () => {
  const { a, id } = await twoPhones();
  await watch(a, 1);
  await settle(a);
  // The same list with the same movie, which the other person didn't watch, and one more.
  const other = person();
  const theirs = await world.phone(other);
  await theirs.db.write((tx) => tx.run("lists", "INSERT INTO lists VALUES (?, 'Theirs', 'private', 0, 1)", [id]));
  await toggleInList({ db: theirs.db, media: movie(1), listId: id });
  await toggleInList({ db: theirs.db, media: movie(2), listId: id });
  await settle(theirs);

  await toggleInList({ db: a.db, media: movie(3), listId: id });
  await a.signIn(other, { joins: true });
  await settle(a, theirs);
  expect(await titles(theirs)).toEqual(["Movie 1", "Movie 2", "Movie 3"]);
  expect(await isWatched(a, 1)).toBe(true);
  expect(await a.db.rows("watched_movies")).toHaveLength(1);
  await world.expectSame(other, a, theirs);
});

it("goes on with the lists on the phone after the account was deleted", async () => {
  const { uid, a } = await twoPhones();
  await a.call("/v1/account", { method: "DELETE" });
  await expect(syncLists(a.db)).rejects.toThrow();
  await a.signIn(uid, { joins: true });
  await settle(a);
  expect(await titles(a)).toEqual(["Movie 1"]);
  await world.expectSame(uid, a);
});

it("says what is wrong, and what is waiting", async () => {
  const { uid, a, id } = await twoPhones();
  const sync = async (signal = new AbortController().signal) => {
    await syncWithAccount({ db: a.db, email: uid, signal });
    return useAccount.getState();
  };
  expect(await sync()).toMatchObject({ email: uid, problem: null, waiting: 0, refused: 0, isSyncing: false });
  const { syncedAt } = useAccount.getState();
  expect(syncedAt).toBeGreaterThan(0);

  a.settings.online = false;
  await renameWatchlist({ db: a.db, id, name: "Sunday" });
  expect(await sync()).toMatchObject({ problem: "offline", waiting: 1, syncedAt, isSyncing: false });
  a.settings.online = true;

  const { token } = a.settings;
  a.settings.token = "expired";
  expect(await sync()).toMatchObject({ problem: "signedOut", waiting: 1 });
  await a.signIn(person());
  expect(await sync()).toMatchObject({ problem: "otherAccount", email: uid, waiting: 1 });
  a.settings.token = token;
  expect(await sync()).toMatchObject({ problem: null, waiting: 0 });

  await a.db.write((tx) => tx.run("lists", "INSERT INTO lists VALUES ('long', ?, 'private', 0, 1)", ["x".repeat(300)]));
  expect(await sync()).toMatchObject({ problem: null, refused: 1 });
});

it("doesn't say anything about a sync that was stopped by signing out", async () => {
  const { uid, a } = await twoPhones();
  const ending = new AbortController();
  const syncing = syncWithAccount({ db: a.db, email: uid, signal: ending.signal });
  ending.abort();
  await syncing;
  expect(useAccount.getState()).toMatchObject({ email: null, syncedAt: null, problem: null });
});
