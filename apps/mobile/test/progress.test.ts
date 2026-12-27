import { app } from "@cinq/db/jazz";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { seasonSections } from "@/components/progress/season-sections";
import { DEFAULT_LIST_ID } from "@/data-access-layer/library/lists";
import type { LibraryDb } from "@/data-access-layer/library/jazz";
import { readLibrary } from "@/data-access-layer/library/library";
import { pruneCatalogue, storeTitle } from "@/data-access-layer/library/progress/catalogue-rows";
import {
  hasUnwatchedBefore,
  readAnnouncedSeasons,
  readEpisodes,
  readMovie,
  readMovies,
  readReadyCounts,
  readSeasonRuns,
  readSeasons,
  readShow,
  readShowProgress,
} from "@/data-access-layer/library/progress/progress-rows";
import {
  loadMissingSeasons,
  loadSeason,
  saveOpenedTitle,
  refreshCatalogue,
  saveToCatalogue,
} from "@/data-access-layer/library/progress/refresh-catalogue";
import {
  setEpisodeWatched,
  setMovieWatched,
  setSeasonWatched,
  setWatchedUpTo,
} from "@/data-access-layer/library/progress/watched-rows";
import { createWatchlist, deleteWatchlist, restoreToList, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { changeSettings, phoneRegion } from "@/data-access-layer/library/settings/settings-rows";
import { useDataSource } from "@/store/data-source-store";
import { openPhone, type Phone } from "./fake-jazz";
import { addMovie, addShow, sameDay, weekly } from "./progress-world";

const tmdb = await vi.hoisted(async () => (await import("./progress-world")).createFakeTmdb());
vi.mock("expo-secure-store", () => ({ getItemAsync: async () => null }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));
vi.mock("@/data-access-layer/tmdb/api", () => ({ fetchDetails: tmdb.fetchDetails, fetchEpisodes: tmdb.fetchEpisodes }));

const TODAY = "2027-01-15";
const DAY = 86_400_000;
let phone: Phone;
let db: LibraryDb;

beforeEach(async () => {
  // Only the clock, so that Jazz and promises still work.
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

const save = (media_type: "movie" | "tv", id: number, listId = DEFAULT_LIST_ID) =>
  toggleInList({
    db,
    listId,
    media: { id, media_type, title: `Saved ${id}`, name: `Saved ${id}`, poster_path: null, backdrop_path: null },
  });

async function follow(...show: Parameters<typeof addShow> extends [unknown, ...infer Rest] ? Rest : never) {
  addShow(tmdb, ...show);
  await save("tv", show[0]);
  await refreshCatalogue(db);
}

const read = () => readLibrary(db);
const show = async (today = TODAY) => readShowProgress(await read(), today)[0];
const watch = (season: number, episode: number, showId = 1) =>
  setEpisodeWatched({ db, showId, season, episode, watched: true });
const watchUpTo = (season: number, episode: number, today = TODAY) =>
  setWatchedUpTo({ db, showId: 1, season, episode, today });

describe("release patterns", () => {
  it("a whole season on one day", async () => {
    await follow(1, { 1: sameDay("2027-01-20", 8) });
    expect(await show()).toMatchObject({ state: "upcoming", aired: 0, season: 1, episode: 1, last_episode_that_day: 8 });
    expect(readSeasonRuns(await read(), TODAY)).toMatchObject([
      { state: "coming", start_date: "2027-01-20", last_date: "2027-01-20", is_open: false, next_first: 1, next_last: 8 },
    ]);
    expect(readSeasonRuns(await read(), "2027-01-20")).toMatchObject([{ state: "running", next_date: "2027-01-20" }]);
    expect(readSeasonRuns(await read(), "2027-01-21")).toMatchObject([{ state: "ended", next_date: null }]);
    expect(await show("2027-01-20")).toMatchObject({ state: "ready", aired: 8, watched: 0, episode: 1 });
    await watchUpTo(1, 3, "2027-01-20");
    expect(await show("2027-01-20")).toMatchObject({ aired: 8, watched: 3, episode: 4, last_episode_that_day: 8 });
  });

  it("two halves", async () => {
    await follow(1, { 1: [...sameDay("2027-01-10", 4), ...sameDay("2027-02-26", 4)] });
    expect(await show()).toMatchObject({ state: "ready", aired: 4, episode: 1, last_episode_that_day: 4 });
    await setSeasonWatched({ db, showId: 1, season: 1, today: TODAY, watched: true });
    expect(await show()).toMatchObject({
      state: "upcoming",
      watched: 4,
      episode: 5,
      last_episode_that_day: 8,
      air_date: "2027-02-26",
    });
    expect(await show("2027-02-26")).toMatchObject({ state: "ready", aired: 8, watched: 4 });
  });

  it("three at once, then one a week", async () => {
    await follow(1, { 1: [...sameDay("2027-01-13", 3), ...weekly("2027-01-20", 5)] });
    expect(await show()).toMatchObject({ state: "ready", aired: 3, last_episode_that_day: 3 });
    expect(readSeasonRuns(await read(), TODAY)).toMatchObject([
      { state: "running", start_date: "2027-01-13", last_date: "2027-02-17", next_first: 4, next_last: 4 },
    ]);
    await watchUpTo(1, 3);
    expect(await show()).toMatchObject({ state: "upcoming", episode: 4, last_episode_that_day: 4, air_date: "2027-01-20" });
  });

  it("one a week, with a late change of date", async () => {
    await follow(1, { 1: weekly("2027-01-01", 6) });
    await watchUpTo(1, 3);
    expect(await show()).toMatchObject({ state: "upcoming", aired: 3, watched: 3, episode: 4, air_date: "2027-01-22" });
    addShow(tmdb, 1, { 1: [...weekly("2027-01-01", 3), ...weekly("2027-02-05", 3)] });
    await refreshCatalogue(db, { force: true });
    expect(await show()).toMatchObject({ state: "upcoming", watched: 3, episode: 4, air_date: "2027-02-05" });
  });
});

describe("seasons in the calendar", () => {
  it("has one row per season, in the order they start, once per show", async () => {
    addShow(tmdb, 2, { 1: weekly("2026-12-25", 8) });
    const other = await createWatchlist({ db, name: "Other" });
    await save("tv", 2);
    await save("tv", 2, other.id);
    await follow(1, { 0: ["2027-01-01"], 1: weekly("2026-07-01", 4), 2: ["2027-03-01", null, null], 3: [null] });
    const runs = readSeasonRuns(await read(), TODAY);
    expect(runs.map((run) => [run.show_id, run.season, run.state, run.is_open])).toEqual([
      [1, 1, "ended", false],
      [2, 1, "running", false],
      [1, 2, "coming", true],
    ]);
  });

  it("keeps a season running in a break, but not for ever", async () => {
    await follow(1, { 1: ["2026-12-20", "2026-12-27", null] });
    expect(readSeasonRuns(await read(), TODAY)).toMatchObject([{ state: "running", next_date: null, next_first: null }]);
    expect(readSeasonRuns(await read(), "2027-06-01")).toMatchObject([{ state: "ended" }]);
  });

  it("knows when a season comes back after a long break", async () => {
    await follow(1, { 1: ["2026-12-20", "2026-12-27", "2027-06-25", "2027-07-02"] });
    expect(readSeasonRuns(await read(), TODAY)).toMatchObject([{ state: "returning", next_date: "2027-06-25", next_first: 3 }]);
    expect(readSeasonRuns(await read(), "2027-06-25")).toMatchObject([{ state: "running" }]);
    expect(readSeasonRuns(await read(), "2027-06-26")).toMatchObject([{ state: "running", next_first: 4 }]);
  });

  it("knows the next season before it has a date, unless the show is over", async () => {
    addShow(tmdb, 2, { 1: ["2026-01-01"], 2: [] }, { status: "Canceled" });
    addShow(tmdb, 3, { 1: ["2026-01-01"], 2: ["2027-03-01"] });
    for (const id of [2, 3]) await save("tv", id);
    // A season in the middle without dates is a gap in TMDB, not news.
    await follow(1, { 0: [], 1: ["2025-01-01"], 2: [null], 3: ["2026-01-01"], 4: [], 5: [] });
    expect(readAnnouncedSeasons(await read())).toMatchObject([{ show_id: 1, season: 4 }]);
  });
});

describe("a show's own screen", () => {
  it("reads every season's episodes in one go, specials last", async () => {
    await follow(1, { 0: ["2027-01-01"], 2: sameDay("2027-01-01", 2), 1: sameDay("2026-01-01", 3) });
    await loadSeason({ db, showId: 1, season: 0 });
    await watch(1, 2);
    const episodes = readEpisodes(await read(), 1);
    expect(episodes.map((row) => [row.season, row.episode, row.is_watched])).toEqual([
      [1, 1, false], [1, 2, true], [1, 3, false], [2, 1, false], [2, 2, false], [0, 1, false],
    ]);
    const sections = seasonSections(readSeasons(await read(), 1, TODAY), episodes, new Set([2]));
    expect(sections.map(({ season, isOpen, data }) => [season.season, isOpen, data.length])).toEqual([
      [1, false, 0], [2, true, 2], [0, false, 0],
    ]);
  });

  it("stays quick with a thousand episodes", async () => {
    await follow(1, Object.fromEntries(Array.from({ length: 40 }, (_, index) => [index + 1, sameDay("2020-01-01", 25)])));
    const started = performance.now();
    const all = readEpisodes(await read(), 1);
    const sections = seasonSections(readSeasons(await read(), 1, TODAY), all, new Set(all.map((row) => row.season)));
    expect(performance.now() - started).toBeLessThan(500);
    expect(sections.reduce((count, section) => count + section.data.length, 0)).toBe(1000);
  });
});

describe("one list", () => {
  it("only has its own titles, and counts what you can watch now", async () => {
    const other = await createWatchlist({ db, name: "Other" });
    const empty = await createWatchlist({ db, name: "Empty" });
    addMovie(tmdb, 5, { KE: { theatrical: "2027-01-05" } });
    addShow(tmdb, 2, { 1: sameDay("2027-02-01", 2) });
    await save("movie", 5, other.id);
    await save("tv", 2, other.id);
    await follow(1, { 1: sameDay("2027-01-01", 2) });
    expect(readShowProgress(await read(), TODAY).map(({ id }) => id)).toEqual([1, 2]);
    expect(readShowProgress(await read(), TODAY, other.id).map(({ id }) => id)).toEqual([2]);
    expect(readMovies(await read(), TODAY, DEFAULT_LIST_ID)).toEqual([]);
    expect(readMovies(await read(), TODAY, other.id)).toHaveLength(1);
    expect(Object.fromEntries(readReadyCounts(await read(), TODAY))).toEqual({
      [DEFAULT_LIST_ID]: { ready: 1, in_theatres: 0 },
      [other.id]: { ready: 0, in_theatres: 1 },
    });
    expect(readReadyCounts(await read(), TODAY).get(empty.id)).toBeUndefined();
    await setMovieWatched({ db, id: 5, watched: true });
    expect(readReadyCounts(await read(), TODAY).has(other.id)).toBe(false);
  });

  it("puts a removed title back where it was", async () => {
    const list = await createWatchlist({ db, name: "Other" });
    await save("movie", 5, list.id);
    const before = (await read()).items;
    await save("movie", 5, list.id);
    expect((await read()).items).toEqual([]);
    vi.setSystemTime(new Date(2027, 0, 16));
    await restoreToList({ db, item: before[0]! });
    expect((await read()).items).toEqual(before);
  });
});

describe("where you are in a show", () => {
  it("knows waiting and finished, and ignores specials", async () => {
    await follow(1, { 0: ["2027-01-01"], 1: sameDay("2026-01-01", 2) });
    await watchUpTo(1, 2);
    expect(await show()).toMatchObject({ state: "waiting", aired: 2, watched: 2, episode: null });
    addShow(tmdb, 1, { 0: ["2027-01-01"], 1: sameDay("2026-01-01", 2) }, { status: "Ended" });
    await refreshCatalogue(db, { force: true });
    expect(await show()).toMatchObject({ state: "finished" });
    addShow(tmdb, 1, { 1: sameDay("2026-01-01", 2), 2: [null, null] });
    // An ended show is asked about once a month.
    vi.setSystemTime(Date.now() + 31 * DAY);
    await refreshCatalogue(db);
    // A new season without dates: there is a next episode, but nothing to wait for yet.
    expect(await show()).toMatchObject({ state: "waiting", season: 2, episode: 1, air_date: null });
  });

  it("puts what you can watch first, then by date", async () => {
    addShow(tmdb, 1, { 1: ["2027-03-01"] });
    addShow(tmdb, 2, { 1: ["2027-02-01"] });
    addShow(tmdb, 3, { 1: ["2027-01-01"] });
    for (const id of [1, 2, 3, 4]) await save("tv", id);
    await refreshCatalogue(db);
    // TMDB doesn't know show 4.
    expect(readShowProgress(await read(), TODAY).map(({ id, state }) => [id, state])).toEqual([
      [3, "ready"],
      [2, "upcoming"],
      [1, "upcoming"],
      [4, "loading"],
    ]);
  });

  it("counts a show once, however many lists it is in", async () => {
    await follow(1, { 1: sameDay("2027-01-01", 3) });
    const other = await createWatchlist({ db, name: "Other" });
    await save("tv", 1, other.id);
    expect(readShowProgress(await read(), TODAY)).toMatchObject([{ aired: 3, watched: 0 }]);
    await toggleInList({ db, listId: other.id, media: { id: 1, media_type: "tv" } as never });
    await watch(1, 1);
    expect(readShowProgress(await read(), TODAY)).toMatchObject([{ aired: 3, watched: 1 }]);
  });

  it("marks up to an episode, without specials or what isn't out", async () => {
    await follow(1, { 0: ["2026-01-01"], 1: sameDay("2026-01-01", 3), 2: weekly("2027-01-08", 3) });
    expect(hasUnwatchedBefore(await read(), 1, 2, 2, TODAY)).toBe(true);
    expect(hasUnwatchedBefore(await read(), 1, 1, 1, TODAY)).toBe(false);
    await watchUpTo(2, 3);
    expect(hasUnwatchedBefore(await read(), 1, 2, 3, TODAY)).toBe(false);
    expect(readSeasons(await read(), 1, TODAY)).toMatchObject([
      { season: 1, aired: 3, watched: 3 },
      { season: 2, aired: 2, watched: 2 },
      { season: 0, aired: 0, watched: 0, is_loaded: false },
    ]);
    await setSeasonWatched({ db, showId: 1, season: 1, today: TODAY, watched: false });
    expect(await show()).toMatchObject({ season: 1, episode: 1, watched: 2 });
  });

  it("marking twice keeps the first time", async () => {
    await follow(1, { 1: sameDay("2026-01-01", 3) });
    await watch(1, 1);
    const before = (await read()).watchedEpisodes;
    vi.setSystemTime(Date.now() + DAY);
    await watch(1, 1);
    await watchUpTo(1, 1);
    expect((await read()).watchedEpisodes).toEqual(before);
    expect(await db.db.all(app.watched_seasons)).toMatchObject([{ episodes: [1] }]);
  });

  it("watching an episode saves a show that was only opened", async () => {
    await saveToCatalogue(db, addShow(tmdb, 1, { 1: sameDay("2026-01-01", 3) }));
    expect(readShowProgress(await read(), TODAY)).toEqual([]);
    expect(readShow(await read(), 1, TODAY)).toMatchObject({ state: "ready", episode: 1 });
    await watch(1, 1);
    expect(await show()).toMatchObject({ id: 1, title: "Show 1", watched: 1 });
    expect((await read()).items).toMatchObject([{ id: 1, list_id: DEFAULT_LIST_ID }]);
  });

  it("saves it to the list you used last once the default one is deleted", async () => {
    await save("movie", 5);
    const old = await createWatchlist({ db, name: "Old" });
    const used = await createWatchlist({ db, name: "Used" });
    vi.setSystemTime(Date.now() + DAY);
    await save("movie", 6, used.id);
    await deleteWatchlist({ db, id: DEFAULT_LIST_ID });
    await saveToCatalogue(db, addShow(tmdb, 1, { 1: sameDay("2026-01-01", 3) }));
    await watch(1, 1);
    const { items, lists } = await read();
    expect(items.find((item) => item.media_type === "tv")).toMatchObject({ id: 1, list_id: used.id });
    expect(lists.map((list) => list.id).sort()).toEqual([old.id, used.id].sort());
  });

  it("asks for no episodes of a show that is only opened, until you mark them", async () => {
    const details = addShow(tmdb, 1, { 1: sameDay("2026-01-01", 3), 2: sameDay("2027-01-01", 3) });
    await saveOpenedTitle(db, details);
    expect(tmdb.requests).toEqual([]);
    expect(hasUnwatchedBefore(await read(), 1, 2, 1, TODAY)).toBe(true);
    await loadSeason({ db, showId: 1, season: 2 });
    await loadMissingSeasons(db, 1);
    await watchUpTo(2, 1);
    expect(await show()).toMatchObject({ aired: 6, watched: 4, season: 2, episode: 2 });
  });

  it("loads specials when they are opened", async () => {
    await follow(1, { 0: ["2026-01-01"], 1: ["2026-01-01"] });
    expect(readEpisodes(await read(), 1, 0)).toEqual([]);
    await loadSeason({ db, showId: 1, season: 0 });
    expect(readEpisodes(await read(), 1, 0)).toMatchObject([{ episode: 1, air_date: "2026-01-01", is_watched: false }]);
  });

  it("splits a long show over several requests", async () => {
    await follow(1, Object.fromEntries(Array.from({ length: 45 }, (_, index) => [index + 1, ["2020-01-01"]])));
    expect(tmdb.requests.filter((request) => request.includes("seasons"))).toHaveLength(3);
    expect(await show()).toMatchObject({ aired: 45 });
  });
});

describe("movies", () => {
  async function addAndRead(...movie: Parameters<typeof addMovie> extends [unknown, ...infer Rest] ? Rest : never) {
    await saveToCatalogue(db, addMovie(tmdb, ...movie));
    return readMovie(await read(), movie[0], TODAY);
  }

  it("goes from announced to digital", async () => {
    expect(await addAndRead(1, {})).toMatchObject({ state: "announced", next_date: null });
    const dates = { KE: { theatrical: "2027-02-01", digital: "2027-05-01" } };
    await addAndRead(1, dates);
    const on = async (today: string) => readMovie(await read(), 1, today);
    expect(await on("2027-01-31")).toMatchObject({ state: "coming", next_date: "2027-02-01", theatrical_country: "KE" });
    expect(await on("2027-02-01")).toMatchObject({ state: "in_theatres", next_date: "2027-05-01" });
    expect(await on("2027-04-01")).toMatchObject({ state: "in_theatres" });
    expect(await on("2027-04-02")).toMatchObject({ state: "released", next_date: "2027-05-01" });
    expect(await on("2027-05-01")).toMatchObject({ state: "digital", next_date: null });
  });

  it("uses the dates of your country, and else of the US", async () => {
    const dates = {
      US: { premiere: "2026-12-01", theatrical: "2027-02-05", digital: "2027-04-01" },
      GB: { theatrical: "2027-01-01" },
    };
    expect(await addAndRead(1, dates)).toMatchObject({ theatrical_date: "2027-02-05", theatrical_country: "US" });
    await changeSettings({ db, change: { region: "GB" } });
    expect(await addAndRead(1, dates)).toMatchObject({
      state: "in_theatres",
      theatrical_country: "GB",
      digital_country: "US",
    });
  });

  it("falls back to the first date anywhere", async () => {
    expect(await addAndRead(1, {}, { release_date: "2027-06-01", status: "Post Production" })).toMatchObject({
      state: "coming",
      next_date: "2027-06-01",
    });
    expect(await addAndRead(2, {}, { release_date: "1994-06-01" })).toMatchObject({ state: "released" });
    expect(await addAndRead(3, {}, { status: "Canceled" })).toMatchObject({ state: "canceled" });
  });

  it("asks again when the country changes", async () => {
    addMovie(tmdb, 1, { KE: { theatrical: "2027-02-01" }, GB: { theatrical: "2027-03-01" } });
    await save("movie", 1);
    await refreshCatalogue(db);
    await changeSettings({ db, change: { region: "GB" } });
    await refreshCatalogue(db);
    expect(readMovies(await read(), TODAY)).toMatchObject([{ theatrical_date: "2027-03-01" }]);
  });

  it("orders them: watchable, theatres, coming by date, watched last", async () => {
    addMovie(tmdb, 1, { US: { theatrical: "2027-09-01" } });
    addMovie(tmdb, 2, { US: { theatrical: "2027-08-01" } });
    addMovie(tmdb, 3, { US: { theatrical: "2027-01-10" } });
    addMovie(tmdb, 4, { US: { theatrical: "2026-01-10", digital: "2026-04-01" } });
    addMovie(tmdb, 5, { US: { theatrical: "2026-01-10", digital: "2026-04-01" } });
    for (const id of [1, 2, 3, 4, 5]) await save("movie", id);
    await refreshCatalogue(db);
    await setMovieWatched({ db, id: 5, watched: true });
    expect(readMovies(await read(), TODAY).map((movie) => movie.id)).toEqual([4, 3, 2, 1, 5]);
  });
});

describe("without a connection", () => {
  it("shows progress and marks episodes", async () => {
    await follow(1, { 1: weekly("2027-01-01", 6) });
    tmdb.offline = true;
    await watchUpTo(1, 3);
    expect(await show()).toMatchObject({ state: "upcoming", watched: 3, air_date: "2027-01-22" });
    // Nothing was fetched, and a week later the next one is there all the same.
    expect(await show("2027-01-22")).toMatchObject({ state: "ready", episode: 4 });
  });

  it("says a new show is loading, and gets it once there is a connection", async () => {
    addShow(tmdb, 1, { 1: ["2027-01-01"] });
    tmdb.offline = true;
    await save("tv", 1);
    await expect(refreshCatalogue(db)).rejects.toMatchObject({ code: "network_error" });
    expect(await show()).toMatchObject({ state: "loading", title: "Saved 1" });
    tmdb.offline = false;
    await refreshCatalogue(db);
    expect(await show()).toMatchObject({ state: "ready", title: "Saved 1" });
  });
});

describe("refreshing", () => {
  it("fetches only what can have changed", async () => {
    await follow(1, { 1: sameDay("2024-01-01", 3), 2: sameDay("2025-01-01", 3), 3: weekly("2027-01-08", 3) });
    tmdb.requests = [];
    await refreshCatalogue(db);
    expect(tmdb.requests).toEqual([]);
    vi.setSystemTime(Date.now() + 4 * DAY);
    await refreshCatalogue(db);
    expect(tmdb.requests).toEqual(["tv:1", "tv:1 seasons 3"]);
  });

  it("leaves room for browsing when the Cinq server is asked", async () => {
    useDataSource.setState({ source: "server" });
    for (const id of [1, 2, 3]) {
      addMovie(tmdb, id, {});
      await save("movie", id);
    }
    // After saving: Jazz needs real timers.
    vi.useFakeTimers({ now: new Date(2027, 0, 15, 12) });
    const refresh = refreshCatalogue(db);
    await vi.advanceTimersByTimeAsync(1000);
    expect(tmdb.requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5000);
    await refresh;
    expect(tmdb.requests).toHaveLength(3);
  });

  it("drops episodes and seasons that TMDB removed, but not what you watched", async () => {
    await follow(1, { 1: sameDay("2027-01-01", 3), 2: sameDay("2027-01-01", 1) });
    await watch(2, 1);
    addShow(tmdb, 1, { 1: sameDay("2027-01-01", 2) });
    await refreshCatalogue(db, { force: true });
    expect(await show()).toMatchObject({ aired: 2, watched: 0 });
    addShow(tmdb, 1, { 1: sameDay("2027-01-01", 2), 2: sameDay("2027-01-01", 1) });
    await refreshCatalogue(db, { force: true });
    expect(await show()).toMatchObject({ aired: 3, watched: 1 });
  });

  it("forgets titles that were only opened, a month later", async () => {
    await follow(1, { 1: ["2027-01-01"] });
    await saveToCatalogue(db, addShow(tmdb, 2, { 1: ["2027-01-01"] }));
    await pruneCatalogue(db, Date.now() + 31 * DAY);
    const { titles, seasons } = await read();
    expect([[...titles.keys()], [...seasons.keys()]]).toEqual([["tv:1"], [1]]);
    // And it can come back.
    await saveToCatalogue(db, addShow(tmdb, 2, { 1: ["2027-01-01"] }));
    expect((await read()).titles.size).toBe(2);
  });

  it("writes only the seasons that changed", async () => {
    await follow(1, { 1: sameDay("2024-01-01", 3), 2: weekly("2027-01-08", 3) });
    const written = async () => {
      const rows = await db.db.all(app.catalogue_seasons.select("season", "$updatedAt"));
      return new Map(rows.map((row) => [row.season, row.$updatedAt.getTime()]));
    };
    const before = await written();
    vi.setSystemTime(Date.now() + DAY);
    addShow(tmdb, 1, { 1: sameDay("2024-01-01", 3), 2: weekly("2027-02-08", 3) });
    await refreshCatalogue(db, { force: true });
    const after = await written();
    expect(after.get(1)).toBe(before.get(1));
    expect(after.get(2)).toBeGreaterThan(before.get(2)!);
  });
});

it("stores a show of 1,200 episodes quickly", async () => {
  const details = addShow(tmdb, 1, { 1: sameDay("2020-01-01", 1200) });
  const episodes = await tmdb.fetchEpisodes(1, [1]);
  await storeTitle({ db, details, episodes, region: "KE" });
  await setSeasonWatched({ db, showId: 1, season: 1, today: TODAY, watched: true });
  expect(await show()).toMatchObject({ aired: 1200, watched: 1200 });
});

it("reads the country from the phone's language", () => {
  expect(["en-KE", "en", "zh-Hant-TW", "sw_KE", "en-US-u-hc-h12"].map(phoneRegion)).toEqual([
    "KE",
    "US",
    "TW",
    "KE",
    "US",
  ]);
});
