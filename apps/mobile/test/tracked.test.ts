import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { trackedMovieText, trackedSections, trackedShowText } from "@/components/tracked/tracked-sections";
import { listSections, splitWatched, type ListRow } from "@/components/watchlist/list-sections";
import { listFacts } from "@/components/watchlist/list-view-options";
import { planAlerts, type Alert } from "@/data-access-layer/library/alerts/plan-alerts";
import { parseBackup, serializeBackup } from "@/data-access-layer/library/backup/format";
import type { LibraryDb } from "@/data-access-layer/library/database/database";
import { readLibrary, toLibraryData } from "@/data-access-layer/library/library";
import { DEFAULT_LIST_ID } from "@/data-access-layer/library/lists";
import { pruneCatalogue, readTitlesToRefresh } from "@/data-access-layer/library/progress/catalogue-rows";
import {
  readAnnouncedSeasons,
  readListCounts,
  readMovies,
  readSeasonRuns,
  readShow,
  readShowProgress,
} from "@/data-access-layer/library/progress/progress-rows";
import { refreshCatalogue, saveOpenedTitle } from "@/data-access-layer/library/progress/refresh-catalogue";
import { readTrackedMovies, readTrackedShows } from "@/data-access-layer/library/progress/tracked";
import { setEpisodeWatched, setMovieWatched, setTitleMuted } from "@/data-access-layer/library/progress/watched-rows";
import { changeSettings } from "@/data-access-layer/library/settings/settings-rows";
import { mergeLibrary, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { useDataSource } from "@/store/data-source-store";
import { openPhone, type Phone } from "./fake-sqlite";
import { addMovie, addShow, sameDay, weekly } from "./progress-world";

const tmdb = await vi.hoisted(async () => (await import("./progress-world")).createFakeTmdb());
vi.mock("expo-secure-store", () => ({ getItemAsync: async () => null }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));
vi.mock("@/data-access-layer/tmdb/api", () => ({ fetchDetails: tmdb.fetchDetails, fetchEpisodes: tmdb.fetchEpisodes }));

const TODAY = "2027-01-15";
const DAY = 86_400_000;
const at = (date: string) => new Date(`${date}T12:00:00`).getTime();
let phone: Phone;
let db: LibraryDb;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 0, 15, 12) });
  tmdb.reset();
  useDataSource.setState({ source: "device", tmdbKey: "test" });
  phone = await openPhone();
  db = phone.db;
  await changeSettings({ db, change: { region: "KE" } });
});
afterEach(async () => {
  vi.useRealTimers();
  await phone.close();
});

const read = () => readLibrary(db);
const nothing = { lists: [], items: [], watched_episodes: [], watched_movies: [], muted_titles: [] };
/** A history that came from Trakt: [show, season, how many episodes, when]. */
const importShows = (...shows: [id: number, season: number, episodes: number, date: string][]) =>
  mergeLibrary({
    db,
    incoming: {
      ...nothing,
      watched_episodes: shows.flatMap(([show_id, season, episodes, date]) =>
        Array.from({ length: episodes }, (_, index) => ({ show_id, season, episode: index + 1, watched_at: at(date) })),
      ),
      names: shows.map(([id]) => ({ id, media_type: "tv" as const, title: `Trakt ${id}` })),
    },
  });
const save = (media_type: "movie" | "tv", id: number) =>
  toggleInList({
    db,
    listId: DEFAULT_LIST_ID,
    media: { id, media_type, title: `Saved ${id}`, name: `Saved ${id}`, poster_path: null, backdrop_path: null },
  });

describe("the Tracked tab", () => {
  it("has one row per show and movie, the last watched first", async () => {
    await importShows([1, 1, 3, "2026-12-01"], [2, 0, 1, "2027-01-10"], [2, 1, 2, "2020-01-01"]);
    await mergeLibrary({ db, incoming: { ...nothing, watched_movies: [{ id: 1, watched_at: 0 }, { id: 9, watched_at: at("2026-05-01") }] } });
    const library = await read();
    expect(readTrackedShows(library)).toMatchObject([
      // The special was last. It doesn't count as one of the episodes.
      { id: 2, title: "Trakt 2", season: 0, episode: 1, watched: 2 },
      // Marked in one tap: the last one is the furthest.
      { id: 1, title: "Trakt 1", season: 1, episode: 3, watched: 3 },
    ]);
    const movies = readTrackedMovies(library);
    expect(movies.map(({ id, title }) => [id, title])).toEqual([[9, null], [1, null]]);
    expect(trackedSections(movies, TODAY).map(({ title, data }) => [title, data.length])).toEqual([["May 2026", 1], ["No date", 1]]);
    expect(trackedMovieText(movies[1]!)).toEqual({ main: "Watched", detail: "" });
  });

  it("a show that was unticked is gone from it", async () => {
    await setEpisodeWatched({ db, showId: 1, season: 1, episode: 1, watched: true });
    await setEpisodeWatched({ db, showId: 1, season: 1, episode: 1, watched: false });
    await setMovieWatched({ db, id: 1, watched: true });
    await setMovieWatched({ db, id: 1, watched: false });
    expect(readTrackedShows(await read())).toEqual([]);
    expect(readTrackedMovies(await read())).toEqual([]);
  });

  it("says what comes next, and only what it knows", async () => {
    const text = async (id: number) => {
      const library = await read();
      const show = readTrackedShows(library).find((row) => row.id === id)!;
      return trackedShowText(show, readShow(library, id, TODAY), TODAY);
    };
    addShow(tmdb, 1, { 1: sameDay("2027-01-01", 3) });
    addShow(tmdb, 2, { 1: sameDay("2027-01-01", 2), 2: ["2027-01-16"] });
    addShow(tmdb, 3, { 1: sameDay("2027-01-01", 2) });
    addShow(tmdb, 4, { 1: sameDay("2015-01-01", 2), 2: sameDay("2016-01-01", 9) });
    await importShows([1, 1, 1, "2027-01-15"], [2, 1, 2, "2027-01-14"], [3, 1, 2, "2027-01-14"], [4, 1, 1, "2015-02-01"]);
    expect(await text(1)).toEqual({ main: "S1 E1 · Just now", detail: "1 episode watched" });
    await refreshCatalogue(db);
    expect(await text(1)).toEqual({ main: "S1 E1 · Just now", detail: "Next: S1 E2 · 2 to watch" });
    expect(await text(2)).toEqual({ main: "S1 E2 · Yesterday", detail: "Next: S2 E1 · Tomorrow" });
    expect(await text(3)).toEqual({ main: "S1 E2 · Yesterday", detail: "You're up to date" });
    expect((await text(4)).detail).toBe("1 episode watched");
    // Its episodes are not here, and aren't needed to know this.
    addShow(tmdb, 5, { 0: ["2015-01-01"], 1: sameDay("2015-01-01", 2) }, { status: "Ended" });
    await importShows([5, 1, 2, "2015-02-01"]);
    await refreshCatalogue(db);
    expect((await text(5)).detail).toBe("Finished · 2 episodes watched");
    expect(tmdb.requests.filter((request) => request.startsWith("tv:5"))).toEqual(["tv:5"]);
  });
});

describe("asking TMDB about what you watched", () => {
  it("asks for your lists first, then from the last watched on, and for a movie only once", async () => {
    for (const id of [1, 2]) addShow(tmdb, id, { 1: ["2026-01-01"] });
    for (const id of [5, 6]) addMovie(tmdb, id, {});
    await importShows([1, 1, 1, "2026-01-02"], [2, 1, 1, "2026-06-01"]);
    await mergeLibrary({ db, incoming: { ...nothing, watched_movies: [{ id: 5, watched_at: at("2026-03-01") }] } });
    await save("movie", 6);
    const due = async () => (await readTitlesToRefresh(db, { region: "KE" })).map(({ media_type, id }) => `${media_type}:${id}`);
    expect(await due()).toEqual(["movie:6", "tv:2", "movie:5", "tv:1"]);
    await refreshCatalogue(db);
    expect(await due()).toEqual([]);
    expect(readTrackedMovies(await read())).toMatchObject([{ title: "Movie 5", poster_path: "/movie.jpg" }]);
    vi.setSystemTime(Date.now() + 40 * DAY);
    expect(await due()).not.toContain("movie:5");
    expect(await due()).toContain("tv:2");
  });

  it("gets the episodes of what you are in the middle of, not of everything you ever watched", async () => {
    addShow(tmdb, 1, { 1: weekly("2027-01-01", 5) });
    addShow(tmdb, 2, { 1: sameDay("2015-01-01", 2), 2: sameDay("2016-01-01", 2) });
    addShow(tmdb, 3, { 1: sameDay("2026-01-01", 2) }, { status: "Ended" });
    await importShows([1, 1, 1, "2027-01-02"], [2, 1, 1, "2015-02-01"], [3, 1, 2, "2026-02-01"]);
    await refreshCatalogue(db);
    expect(tmdb.requests).toEqual(["tv:1", "tv:3", "tv:2", "tv:1 seasons 1"]);
    tmdb.requests = [];
    await refreshCatalogue(db);
    expect(tmdb.requests).toEqual([]);
    // Started again after all these years.
    await setEpisodeWatched({ db, showId: 2, season: 1, episode: 2, watched: true });
    await refreshCatalogue(db);
    expect(tmdb.requests).toEqual(["tv:2", "tv:2 seasons 1,2"]);
    expect(readShow(await read(), 2, TODAY)).toMatchObject({ state: "ready", season: 2, episode: 1 });
  });

  it("gets the episodes once you tick one of a show you only opened", async () => {
    await saveOpenedTitle(db, addShow(tmdb, 1, { 1: sameDay("2026-01-01", 2), 2: sameDay("2026-06-01", 2) }));
    expect(tmdb.requests).toEqual([]);
    await setEpisodeWatched({ db, showId: 1, season: 1, episode: 1, watched: true });
    await refreshCatalogue(db);
    expect(readShow(await read(), 1, TODAY)).toMatchObject({ state: "ready", aired: 4, watched: 1 });
  });

  it("keeps the name of what TMDB doesn't have, and asks again a week later", async () => {
    await importShows([1, 1, 1, "2027-01-02"]);
    await refreshCatalogue(db);
    tmdb.requests = [];
    await refreshCatalogue(db);
    expect(tmdb.requests).toEqual([]);
    vi.setSystemTime(Date.now() + 8 * DAY);
    await refreshCatalogue(db);
    expect(tmdb.requests).toEqual(["tv:1"]);
    vi.setSystemTime(Date.now() + 90 * DAY);
    await pruneCatalogue(db);
    expect(readTrackedShows(await read())).toMatchObject([{ title: "Trakt 1", poster_path: null }]);
  });

  it("takes the names along to another phone", async () => {
    await importShows([1, 1, 1, "2027-01-02"]);
    const file = serializeBackup(toLibraryData(await read()));
    const other = await openPhone();
    await mergeLibrary({ db: other.db, incoming: parseBackup(file) });
    expect(readTrackedShows(await readLibrary(other.db))).toMatchObject([{ id: 1, title: "Trakt 1" }]);
    await other.close();
  });
});

describe("the calendar and alerts", () => {
  const calendar = async () => [...new Set(readSeasonRuns(await read(), TODAY).map((run) => run.show_id))].sort();

  it("follow shows outside your lists while you are in the middle of them", async () => {
    addShow(tmdb, 1, { 1: weekly("2027-01-01", 5) });
    // Stopped years ago, with episodes left.
    addShow(tmdb, 2, { 1: sameDay("2015-01-01", 9), 2: ["2027-03-01"] });
    // Seen all there was, years ago. It comes back.
    addShow(tmdb, 3, { 1: sameDay("2020-01-01", 2), 2: ["2027-03-01"] });
    addShow(tmdb, 4, { 1: sameDay("2026-01-01", 2) }, { status: "Ended" });
    // Trakt doesn't know when.
    addShow(tmdb, 5, { 1: sameDay("2020-01-01", 2), 2: [null] });
    await importShows([1, 1, 1, "2027-01-02"], [2, 1, 1, "2015-02-01"], [3, 1, 2, "2020-02-01"], [4, 1, 2, "2026-02-01"]);
    await mergeLibrary({
      db,
      incoming: { ...nothing, watched_episodes: [1, 2].map((episode) => ({ show_id: 5, season: 1, episode, watched_at: 0 })) },
    });
    await refreshCatalogue(db);
    expect(await calendar()).toEqual([1, 3, 5]);
    expect(readAnnouncedSeasons(await read())).toMatchObject([{ show_id: 5, season: 2 }]);

    const planned: Alert[] = [];
    const notifier = { schedule: async (alert: Alert) => planned.push(alert), cancel: async () => undefined, waiting: async () => [] };
    await planAlerts({}, { library: await read(), notifier, region: "KE" });
    expect([...new Set(planned.map((alert) => alert.media_id))].sort()).toEqual([1, 3]);
  });

  it("leave a show out once you turn its alerts off or have seen it all", async () => {
    addShow(tmdb, 1, { 1: sameDay("2027-01-01", 2) }, { status: "Ended" });
    await importShows([1, 1, 1, "2027-01-02"]);
    await refreshCatalogue(db);
    expect(await calendar()).toEqual([1]);
    await setTitleMuted({ db, type: "tv", id: 1, muted: true });
    expect(await calendar()).toEqual([]);
    await setTitleMuted({ db, type: "tv", id: 1, muted: false });
    await setEpisodeWatched({ db, showId: 1, season: 1, episode: 2, watched: true });
    expect(await calendar()).toEqual([]);
  });

  it("have a show once that is also in a list", async () => {
    addShow(tmdb, 1, { 1: weekly("2027-01-01", 5) });
    await importShows([1, 1, 1, "2027-01-02"]);
    await save("tv", 1);
    await refreshCatalogue(db);
    expect(readSeasonRuns(await read(), TODAY)).toHaveLength(1);
  });
});

describe("how far you are with a list", () => {
  it("counts what you are done with, and puts that below the rest", async () => {
    addShow(tmdb, 1, { 1: sameDay("2026-01-01", 1) });
    addShow(tmdb, 2, { 1: sameDay("2026-01-01", 1), 2: ["2027-02-01"] });
    addShow(tmdb, 3, { 1: sameDay("2026-01-01", 2) });
    addMovie(tmdb, 4, { KE: { digital: "2026-01-01" } });
    for (const id of [1, 2, 3]) await save("tv", id);
    await save("movie", 4);
    await importShows([1, 1, 1, "2027-01-02"], [2, 1, 1, "2027-01-02"], [3, 1, 1, "2027-01-02"]);
    await refreshCatalogue(db);
    await setMovieWatched({ db, id: 4, watched: true });

    const library = await read();
    const count = readListCounts(library, TODAY).get(DEFAULT_LIST_ID);
    // Show 2 has an episode coming, so you aren't done with it.
    expect(count).toEqual({ ready: 1, in_theatres: 0, watched: 2 });
    expect(listFacts(4, count)).toBe("2 of 4 watched");
    expect(listFacts(4, undefined)).toBe("4 titles");

    const shows = new Map(readShowProgress(library, TODAY).map((show) => [show.id, show]));
    const movies = new Map(readMovies(library, TODAY).map((movie) => [movie.id, movie]));
    const rows = [...library.items]
      .sort((a, b) => a.id - b.id)
      .map((item): ListRow =>
        item.media_type === "tv"
          ? { item, type: "tv", progress: shows.get(item.id) }
          : { item, type: "movie", progress: movies.get(item.id) },
      );
    const ids = (sections: ReturnType<typeof listSections>) => sections.map(({ title, data }) => [title, ...data.map((row) => row.item.id)]);
    expect(ids(listSections(rows))).toEqual([["Ready to watch", 3], ["Coming up", 2], ["Watched", 1, 4]]);
    expect(ids(splitWatched(rows))).toEqual([["", 2, 3], ["Watched", 1, 4]]);
  });
});
