import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import {
  cancelPlanned,
  planAlerts,
  type Alert,
  type PlannedAlerts,
} from "@/data-access-layer/library/alerts/plan-alerts";
import { DEFAULT_LIST_ID } from "@/data-access-layer/library/lists";
import type { LibraryDb } from "@/data-access-layer/library/database/database";
import { readLibrary } from "@/data-access-layer/library/library";
import { refreshCatalogue } from "@/data-access-layer/library/progress/refresh-catalogue";
import {
  setEpisodeWatched,
  setMovieWatched,
  setTitleMuted,
} from "@/data-access-layer/library/progress/watched-rows";
import { toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { changeSettings } from "@/data-access-layer/library/settings/settings-rows";
import { useDataSource } from "@/store/data-source-store";
import { openPhone, type Phone } from "./fake-sqlite";
import { addMovie, addShow, sameDay, weekly } from "./progress-world";

const tmdb = await vi.hoisted(async () => (await import("./progress-world")).createFakeTmdb());
vi.mock("expo-secure-store", () => ({ getItemAsync: async () => null }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));
vi.mock("@/data-access-layer/tmdb/api", () => ({ fetchDetails: tmdb.fetchDetails, fetchEpisodes: tmdb.fetchEpisodes }));

let phone: Phone;
let db: LibraryDb;
let planned: PlannedAlerts;
/** What the system holds, and what it showed or was told to show at once. */
let scheduled: Map<string, Alert>;
let calls: string[];
/** What the system still has to show. */
let waiting: string[];

const notifier = {
  schedule: async (alert: Alert) => {
    calls.push(`${alert.fireAt === null ? "show" : "plan"} ${alert.id}`);
    scheduled.set(alert.id, alert);
  },
  cancel: async (id: string) => {
    calls.push(`cancel ${id}`);
    scheduled.delete(id);
  },
  waiting: async () => waiting,
};

const at = (month: number, day: number, hour = 12) => new Date(2027, month - 1, day, hour);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: at(1, 15) });
  tmdb.reset();
  planned = {};
  scheduled = new Map();
  calls = [];
  waiting = [];
  useDataSource.setState({ source: "device", tmdbKey: "test" });
  phone = await openPhone();
  db = phone.db;
  await changeSettings({ db, change: { region: "KE" } });
});
afterEach(async () => {
  vi.useRealTimers();
  await phone.close();
});

async function save(media_type: "movie" | "tv", id: number) {
  const media = { id, media_type, title: `Movie ${id}`, name: `Show ${id}`, poster_path: null, backdrop_path: null };
  await toggleInList({ db, listId: DEFAULT_LIST_ID, media });
  await refreshCatalogue(db);
}

async function plan(now = new Date(), isFirstTime = false) {
  vi.setSystemTime(now);
  calls = [];
  await planAlerts(planned, { library: await readLibrary(db), notifier, region: "KE", now, isFirstTime });
  return calls;
}

const bodies = () =>
  [...scheduled.values()].map(({ id, body, fireAt }) => [id, body, fireAt === null ? null : new Date(fireAt)]);

it("a movie: a month before, in theatres, on digital", async () => {
  addMovie(tmdb, 1, { KE: { theatrical: "2027-02-20" }, US: { digital: "2027-03-10" } });
  await save("movie", 1);
  await plan();
  expect(bodies()).toEqual([
    ["movie:1:soon", "Comes to theatres on Saturday 20 Feb", at(1, 21, 9)],
    ["movie:1:theatres", "In theatres on Saturday 20 Feb", at(2, 20, 9)],
    ["movie:1:digital", "On digital on Wednesday 10 Mar (US date)", at(3, 10, 9)],
  ]);
  // Nothing changed, so the system isn't asked again. After a force stop it is.
  expect(await plan()).toEqual([]);
  expect(await plan(new Date(), true)).toHaveLength(3);
});

it("a movie with only a first date somewhere", async () => {
  addMovie(tmdb, 1, {}, { release_date: "2027-02-01" });
  await save("movie", 1);
  await plan();
  expect(bodies()).toEqual([["movie:1:release", "Out on Monday 1 Feb", at(2, 1, 9)]]);
});

it("a show you watch: every date once. One you only saved: when a season starts", async () => {
  const seasons = { 1: sameDay("2026-01-01", 2), 2: [...sameDay("2027-01-20", 3), ...weekly("2027-01-27", 2)] };
  addShow(tmdb, 1, seasons);
  addShow(tmdb, 2, seasons);
  await save("tv", 1);
  await save("tv", 2);
  await setEpisodeWatched({ db, showId: 1, season: 1, episode: 1, watched: true });
  await plan();
  expect(bodies()).toEqual([
    ["tv:1:s2:e1", "Season 2 starts on Wednesday 20 Jan", at(1, 20, 9)],
    ["tv:2:s2:e1", "Season 2 starts on Wednesday 20 Jan", at(1, 20, 9)],
    ["tv:1:s2:e4", "S2 E4 comes out on Wednesday 27 Jan", at(1, 27, 9)],
    ["tv:1:s2:e5", "S2 E5 comes out on Wednesday 3 Feb", at(2, 3, 9)],
  ]);
});

it("the second half of a season is one alert", async () => {
  addShow(tmdb, 1, { 1: [...sameDay("2027-01-01", 4), ...sameDay("2027-02-01", 4)] });
  await save("tv", 1);
  await setEpisodeWatched({ db, showId: 1, season: 1, episode: 1, watched: true });
  await plan();
  expect(bodies()).toEqual([["tv:1:s1:e5", "S1 E5–E8 come out on Monday 1 Feb", at(2, 1, 9)]]);
});

it("moves with the date, and goes when you mute, watch or remove the title", async () => {
  for (const id of [1, 2, 3]) {
    addMovie(tmdb, id, { KE: { digital: "2027-02-01" } });
    await save("movie", id);
  }
  await plan();
  addMovie(tmdb, 1, { KE: { digital: "2027-02-10" } });
  await refreshCatalogue(db, { force: true });
  await setTitleMuted({ db, type: "movie", id: 2, muted: true });
  await setMovieWatched({ db, id: 3, watched: true });
  expect(await plan()).toEqual(["plan movie:1:digital", "cancel movie:2:digital", "cancel movie:3:digital"]);
  expect(bodies()).toEqual([["movie:1:digital", "On digital on Wednesday 10 Feb", at(2, 10, 9)]]);
  await toggleInList({ db, listId: DEFAULT_LIST_ID, media: { id: 1, media_type: "movie" } as never });
  expect(await plan()).toEqual(["cancel movie:1:digital"]);
});

it("doesn't repeat what was shown, or tell what was out when you saved it", async () => {
  addMovie(tmdb, 1, { KE: { digital: "2027-01-18" } });
  addMovie(tmdb, 2, { KE: { digital: "2027-01-14" } });
  await save("movie", 1);
  await save("movie", 2);
  expect(await plan()).toEqual(["plan movie:1:digital"]);
  expect(await plan(at(1, 18, 10))).toEqual([]);
  expect(await plan(at(1, 19, 10), true)).toEqual([]);
});

it("shows what the phone forgot when the app was force-stopped", async () => {
  addMovie(tmdb, 1, { KE: { digital: "2027-01-18" } });
  await save("movie", 1);
  await plan();
  waiting = ["movie:1:digital"];
  expect(await plan(at(1, 19, 10), true)).toEqual(["show movie:1:digital"]);
  expect(bodies()[0]?.[1]).toBe("On digital since 18 Jan");
  waiting = [];
  expect(await plan(at(1, 19, 11), true)).toEqual([]);
});

it("tells at once about a date that TMDB learned late", async () => {
  addMovie(tmdb, 1, {});
  await save("movie", 1);
  expect(await plan()).toEqual([]);
  vi.setSystemTime(at(1, 20));
  addMovie(tmdb, 1, { KE: { digital: "2027-01-18" } });
  await refreshCatalogue(db, { force: true });
  expect(await plan(at(1, 20))).toEqual(["show movie:1:digital"]);
  expect(bodies()[0]?.[1]).toBe("On digital since 18 Jan");
  expect(await plan(at(1, 21))).toEqual([]);
});

it("alerts again when a movie is moved after its alert", async () => {
  addMovie(tmdb, 1, { KE: { theatrical: "2027-01-18" } });
  await save("movie", 1);
  await plan();
  vi.setSystemTime(at(1, 18));
  addMovie(tmdb, 1, { KE: { theatrical: "2027-02-01" } });
  await refreshCatalogue(db, { force: true });
  expect(await plan(at(1, 18))).toEqual(["plan movie:1:theatres"]);
});

it("plans the nearest ones when there are too many", async () => {
  addShow(tmdb, 1, { 1: ["2026-01-01", ...Array.from({ length: 80 }, (_, day) => `2027-0${day < 28 ? 2 : 3}-${String((day % 28) + 1).padStart(2, "0")}`)] });
  await save("tv", 1);
  await setEpisodeWatched({ db, showId: 1, season: 1, episode: 1, watched: true });
  await plan();
  expect(scheduled.size).toBeLessThanOrEqual(60);
  expect([...scheduled.values()][0]?.fireAt).toBe(at(2, 1, 9).getTime());
});

it("turning alerts off cancels what is planned", async () => {
  addMovie(tmdb, 1, { KE: { digital: "2027-02-01" } });
  await save("movie", 1);
  await plan();
  await cancelPlanned(planned, notifier);
  expect(scheduled.size).toBe(0);
  expect(await plan()).toEqual(["plan movie:1:digital"]);
});

it("comes at nine in the morning where you are", async () => {
  const zone = process.env.TZ;
  try {
    addMovie(tmdb, 1, { KE: { digital: "2027-02-01" } });
    await save("movie", 1);
    const fireAt = async (timeZone: string) => {
      process.env.TZ = timeZone;
      await planAlerts(planned, { library: await readLibrary(db), notifier, region: "KE" });
      return new Date(scheduled.get("movie:1:digital")?.fireAt ?? 0).toISOString();
    };
    expect(await fireAt("Africa/Nairobi")).toBe("2027-02-01T06:00:00.000Z");
    // Flying to New York plans it again.
    expect(await fireAt("America/New_York")).toBe("2027-02-01T14:00:00.000Z");
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

it("tells at once about an episode whose date came late", async () => {
  addShow(tmdb, 1, { 1: ["2026-01-01", null, null] });
  await save("tv", 1);
  await setEpisodeWatched({ db, showId: 1, season: 1, episode: 1, watched: true });
  await plan();
  vi.setSystemTime(at(1, 20));
  addShow(tmdb, 1, { 1: ["2026-01-01", "2027-01-19", "2027-01-19"] });
  await refreshCatalogue(db, { force: true });
  await plan(at(1, 20));
  expect(bodies()).toEqual([["tv:1:s1:e2", "S1 E2–E3 came out on 19 Jan", null]]);
});
