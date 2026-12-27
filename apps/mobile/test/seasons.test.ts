import { app } from "@cinq/db/jazz";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { readLibrary, toLibraryData } from "@/data-access-layer/library/library";
import { moveOldEpisodes } from "@/data-access-layer/library/progress/old-episodes";
import { setEpisodeWatched, setSeasonWatched } from "@/data-access-layer/library/progress/watched-rows";
import { mergeLibrary, write } from "@/data-access-layer/library/watchlist-rows";
import { openPhone, type Phone } from "./fake-jazz";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));

let phone: Phone;
beforeEach(async () => void (phone = await openPhone()));
afterEach(() => phone.close());

const at = (day: number) => new Date(Date.UTC(2026, 0, day));
const tick = (episode: number, watched = true, season = 1) =>
  setEpisodeWatched({ db: phone.db, showId: 5, season, episode, watched });
const seasons = () => phone.db.db.all(app.watched_seasons);
const old = () => phone.db.db.all(app.watched_episodes);
const watched = async () => toLibraryData(await readLibrary(phone.db)).watched_episodes;
const sorted = async () =>
  (await watched()).sort((a, b) => a.show_id - b.show_id || a.season - b.season || a.episode - b.episode);

type Old = { season?: number; episode: number; trakt?: "sent" | "seen" | "removed" };
/** Rows as an older version wrote them. */
const addOld = (rows: Old[]) =>
  write(phone.db, async (tx) => {
    for (const { season = 1, episode, trakt = null } of rows) {
      tx.insert(app.watched_episodes, { show_id: 5, season, episode, watched_at: at(episode % 28), trakt });
    }
  });

it("keeps one row per season, with the watched episodes in it", async () => {
  await tick(3);
  await tick(1);
  await tick(2, true, 2);
  expect((await seasons()).map((row) => [row.season, row.episodes]).sort()).toEqual([[1, [1, 3]], [2, [2]]]);
  await tick(3, false);
  await tick(2, false, 2);
  expect((await seasons()).map((row) => [row.season, row.episodes])).toEqual([[1, [1]]]);
});

it("loses nothing when changes to one season overlap", async () => {
  await tick(9);
  await Promise.all([...[1, 2, 3, 4].map((episode) => tick(episode)), tick(9, false)]);
  expect(await seasons()).toMatchObject([{ episodes: [1, 2, 3, 4] }]);
});

it("moves the rows of an older version, and shows the same before, during and after", async () => {
  await addOld([
    ...Array.from({ length: 120 }, (_, index) => ({ episode: index + 1 })),
    { season: 2, episode: 1, trakt: "seen" },
    { season: 2, episode: 2, trakt: "sent" },
    { season: 2, episode: 3, trakt: "removed" },
    // Unmarked and marked again, so it had two rows.
    { season: 2, episode: 4, trakt: "removed" },
    { season: 2, episode: 4 },
    { season: 3, episode: 1, trakt: "removed" },
  ]);
  const before = await sorted();
  expect(before).toHaveLength(123);

  // Stops after the first part.
  let looks = 0;
  await moveOldEpisodes(phone.db, { get aborted() { return looks++ > 0; } } as AbortSignal);
  expect((await old()).length).toBeGreaterThan(0);
  expect((await seasons()).length).toBeGreaterThan(0);
  expect(await sorted()).toEqual(before);

  await moveOldEpisodes(phone.db);
  expect(await old()).toEqual([]);
  expect(await sorted()).toEqual(before);
  const rows = (await seasons()).sort((a, b) => a.season - b.season);
  expect(rows).toHaveLength(3);
  expect(rows.slice(1)).toMatchObject([
    { episodes: [1, 2, 4], trakt_seen: [1], trakt_sent: [2], trakt_removed: [3, 4] },
    { episodes: [], trakt_seen: [], trakt_sent: [], trakt_removed: [1] },
  ]);
});

it("can change a season that wasn't moved yet", async () => {
  await addOld([{ episode: 1 }, { episode: 2, trakt: "seen" }, { episode: 3 }]);
  await tick(1, false);
  expect((await sorted()).map((row) => row.episode)).toEqual([2, 3]);
  expect(await old()).toEqual([]);
  await setSeasonWatched({ db: phone.db, showId: 5, season: 1, today: "2026-12-26", watched: false });
  expect(await seasons()).toMatchObject([{ episodes: [], trakt_removed: [2] }]);
});

it("reads two rows for one season as one, and makes them one when it changes", async () => {
  const none = { trakt_sent: [], trakt_seen: [], trakt_removed: [] };
  await write(phone.db, async (tx) => {
    tx.insert(app.watched_seasons, { show_id: 5, season: 1, episodes: [1, 2], watched_at: [at(1), at(2)], ...none });
    tx.insert(app.watched_seasons, { show_id: 5, season: 1, episodes: [2, 3], watched_at: [at(4), at(3)], ...none });
  });
  const expected = [[1, at(1)], [2, at(4)], [3, at(3)]].map(([episode, time]) => [episode, Number(time)]);
  expect((await sorted()).map((row) => [row.episode, row.watched_at])).toEqual(expected);
  await tick(4);
  expect(await seasons()).toMatchObject([{ episodes: [1, 2, 3, 4], watched_at: [at(1), at(4), at(3), expect.any(Date)] }]);
});

it("holds a season with thousands of episodes", async () => {
  const watched_episodes = Array.from({ length: 6000 }, (_, index) => ({ show_id: 5, season: 1, episode: index + 1, watched_at: index }));
  await mergeLibrary({ db: phone.db, incoming: { lists: [], items: [], watched_episodes, watched_movies: [], muted_titles: [] } });
  await tick(6001);
  expect(await watched()).toHaveLength(6001);
});
