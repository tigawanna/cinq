import { strToU8, zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackupError } from "@/data-access-layer/library/backup/format";
import { readLibrary } from "@/data-access-layer/library/library";
import { DEFAULT_LIST_ID } from "@/data-access-layer/library/lists";
import { storeTitle } from "@/data-access-layer/library/progress/catalogue-rows";
import { readTrackedMovies, readTrackedShows } from "@/data-access-layer/library/progress/tracked";
import { setEpisodeWatched } from "@/data-access-layer/library/progress/watched-rows";
import { isEmptyPlan, planImport } from "@/data-access-layer/library/trakt/import";
import { readTraktExport } from "@/data-access-layer/library/trakt/read-export";
import { mergeLibrary, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { openPhone, type Phone } from "./fake-sqlite";

vi.mock("expo-file-system", () => ({ File: class {} }));
vi.mock("expo-secure-store", () => ({}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));

const NOW = Date.parse("2026-12-25T12:00:00.000Z");

const ids = (tmdb: number | null) => ({ trakt: 1, slug: "x", imdb: "tt1", tmdb });
const movie = (tmdb: number | null, title = `Movie ${tmdb}`) => ({ title, year: 2020, ids: ids(tmdb) });
const show = (tmdb: number) => ({ title: `Show ${tmdb}`, year: 2020, ids: ids(tmdb) });
const listed = (rest: object) => ({ rank: 1, id: 1, listed_at: "2026-01-02T03:04:05.000Z", notes: null, ...rest });
const watched = (tv: object, season: number, number: number, watched_at = "2026-11-01T20:00:00.000Z") => ({
  id: 1,
  watched_at,
  action: "watch",
  type: "episode",
  episode: { season, number, title: "x", ids: ids(9) },
  show: tv,
});
const seen = (film: object, watched_at: string) => ({ id: 1, watched_at, action: "watch", type: "movie", movie: film });

const zip = (files: Record<string, unknown>) =>
  zipSync(Object.fromEntries(Object.entries(files).map(([name, rows]) => [name, strToU8(JSON.stringify(rows))])));
const read = (files: Record<string, unknown>) => readTraktExport(zip(files), NOW);
const itemsOf = ({ data }: ReturnType<typeof read>, list: string) =>
  data.items.filter((item) => item.list_id === list).map((item) => `${item.media_type}:${item.id}`);

describe("reading the export", () => {
  it("turns the watchlist, favorites and lists into lists", () => {
    const found = read({
      "lists-watchlist.json": [
        listed({ type: "movie", movie: movie(1) }),
        listed({ type: "show", show: show(2) }),
        listed({ type: "season", season: { number: 2 }, show: show(2) }),
        listed({ type: "episode", episode: { season: 1, number: 1 }, show: show(3) }),
      ],
      "lists-favorites.json": [],
      "lists-lists.json": [{ name: " Weekend ", created_at: "2020-01-01T00:00:00.000Z", ids: { trakt: 77, slug: "weekend" } }],
      "lists-list-77-weekend.json": [listed({ type: "movie", movie: movie(1) }), listed({ type: "person", person: {} })],
    });
    expect(itemsOf(found, DEFAULT_LIST_ID)).toEqual(["movie:1", "tv:2", "tv:3"]);
    expect(itemsOf(found, "trakt-77")).toEqual(["movie:1"]);
    expect(found.data.lists).toEqual([
      { id: DEFAULT_LIST_ID, name: "Watchlist", created_at: 0 },
      { id: "trakt-77", name: "Weekend", created_at: Date.parse("2020-01-01") },
    ]);
    expect(found.data.items[0]).toMatchObject({ title: "Movie 1", added_at: Date.parse("2026-01-02T03:04:05Z") });
    expect(found.skipped).toBe(1);
  });

  it("reads a history in parts, and keeps the last time of what was watched twice", () => {
    const found = read({
      "watched-history-1.json": [
        watched(show(5), 1, 1, "2026-11-01T20:00:00.000Z"),
        seen(movie(1), "2024-05-01T00:00:00.000Z"),
      ],
      "watched-history-2.json": [
        watched(show(5), 1, 1, "2020-11-01T20:00:00.000Z"),
        watched(show(5), 0, 1),
        seen(movie(1), "2025-05-01T00:00:00.000Z"),
      ],
      "watched-movies.json": [
        { plays: 2, last_watched_at: "2026-05-01T00:00:00.000Z", movie: movie(1) },
        { plays: 1, last_watched_at: "1970-01-01T00:00:00.000Z", movie: movie(8) },
      ],
    });
    expect(found.data.watched_episodes).toEqual([
      { show_id: 5, season: 1, episode: 1, watched_at: Date.parse("2026-11-01T20:00:00Z") },
      { show_id: 5, season: 0, episode: 1, watched_at: Date.parse("2026-11-01T20:00:00Z") },
    ]);
    // Trakt writes 1970 when the date isn't known.
    expect(found.data.watched_movies).toEqual([
      { id: 1, watched_at: Date.parse("2025-05-01") },
      { id: 8, watched_at: 0 },
    ]);
  });

  it("makes no list of what was watched, but keeps the names and which shows were dropped", () => {
    const found = read({
      "watched-history.json": [watched(show(1), 1, 1), watched(show(5), 1, 1), seen(movie(2), "2024-05-01T00:00:00.000Z")],
      "hidden-progress-watched.json": [
        { hidden_at: "2019-01-01T00:00:00.000Z", type: "show", show: show(5) },
        { hidden_at: "2019-01-01T00:00:00.000Z", type: "show", show: show(6) },
      ],
    });
    expect(found.data).toMatchObject({ lists: [], items: [] });
    expect(found.data.names).toEqual([
      { id: 1, media_type: "tv", title: "Show 1" },
      { id: 5, media_type: "tv", title: "Show 5" },
      { id: 2, media_type: "movie", title: "Movie 2" },
    ]);
    // Show 6 was never watched, so there is nothing to keep quiet about.
    expect(found.data.muted_titles).toEqual([{ id: 5, media_type: "tv", muted_at: NOW }]);
  });

  it("counts what it can't use, and goes on", () => {
    const found = read({
      "watched-history.json": [seen(movie(null), "2024-05-01T00:00:00.000Z"), { nonsense: true }, null, watched(show(1), 1, 1)],
      "lists-watchlist.json": [listed({ type: "movie", movie: movie(null) }), listed({ type: "movie", movie: movie(3) })],
    });
    expect(found.skipped).toBe(4);
    expect(found.data.watched_episodes).toHaveLength(1);
    expect(itemsOf(found, DEFAULT_LIST_ID)).toEqual(["movie:3"]);
  });

  it("reads files in a folder", () => {
    const found = read({ "trakt-me/watched-history.json": [seen(movie(1), "2024-05-01T00:00:00.000Z")] });
    expect(found.data.watched_movies).toHaveLength(1);
  });

  it("says so when it is another file", () => {
    expect(() => readTraktExport(strToU8("{}"))).toThrow(BackupError);
    expect(() => read({ "photos.json": [] })).toThrow("isn't a Trakt export");
    expect(() => readTraktExport(zipSync({ "watched-history.json": strToU8("[{") }))).toThrow("damaged");
  });
});

describe("adding it to Cinq", () => {
  let phone: Phone;
  beforeEach(async () => {
    phone = await openPhone();
  });
  afterEach(() => phone.close());

  const files = {
    "lists-watchlist.json": [listed({ type: "movie", movie: movie(1) })],
    "watched-history.json": [watched(show(5), 1, 1), watched(show(6), 1, 1), seen(movie(2), "2024-05-01T00:00:00.000Z")],
  };
  const plan = async () => planImport(await readLibrary(phone.db), read(files));

  it("only adds what isn't here, and nothing the second time", async () => {
    await toggleInList({
      db: phone.db,
      media: { id: 5, media_type: "tv", name: "Show 5", poster_path: null, backdrop_path: null },
      listId: DEFAULT_LIST_ID,
    });
    await setEpisodeWatched({ db: phone.db, showId: 5, season: 1, episode: 1, watched: true });

    const first = await plan();
    expect(first.data.items.map((item) => item.key)).toEqual([`${DEFAULT_LIST_ID}/movie:1`]);
    expect(first.data.watched_episodes.map((row) => row.show_id)).toEqual([6]);
    expect(await mergeLibrary({ db: phone.db, incoming: first.data })).toMatchObject({ added: 1, watched: 2, skipped: 0 });
    expect(isEmptyPlan(await plan())).toBe(true);

    // What was watched has a name before TMDB is asked, and the lists are as they were.
    const library = await readLibrary(phone.db);
    expect(readTrackedShows(library).map((each) => [each.id, each.title])).toEqual([[5, "Show 5"], [6, "Show 6"]]);
    expect(readTrackedMovies(library)).toMatchObject([{ id: 2, title: "Movie 2" }]);
    expect(library.items.map((item) => item.id).sort()).toEqual([1, 5]);
  });

  it("adds a long history, and nothing of it when that was stopped", async () => {
    const history = Array.from({ length: 2300 }, (_, i) => watched(show(1 + Math.floor(i / 100)), 1 + (Math.floor(i / 10) % 10), 1 + (i % 10)));
    const all = { "watched-history.json": history, "lists-watchlist.json": [listed({ type: "movie", movie: movie(1) })] };
    const planned = async () => planImport(await readLibrary(phone.db), read(all));
    const stopped = mergeLibrary({
      db: phone.db,
      incoming: (await planned()).data,
      onProgress: (done) => {
        if (done > 0.4) throw new Error("stopped");
      },
    });
    await expect(stopped).rejects.toThrow("stopped");
    const left = (await planned()).data;
    expect(left.items).toHaveLength(1);
    expect(left.watched_episodes).toHaveLength(2300);

    const progress: number[] = [];
    await mergeLibrary({
      db: phone.db,
      incoming: (await planned()).data,
      onProgress: (done) => progress.push(done),
    });
    expect(progress.at(-1)).toBe(1);
    expect(isEmptyPlan(await planned())).toBe(true);
  });

  it("gets the poster when TMDB is asked for the dates", async () => {
    await mergeLibrary({ db: phone.db, incoming: (await plan()).data });
    const details = { id: 1, media_type: "movie", title: "Movie 1", poster_path: "/p.jpg", backdrop_path: "/b.jpg", vote_average: 7, release_date: "2020-02-03" };
    await storeTitle({ db: phone.db, details: details as never, region: "KE" });
    const [row] = await phone.db.rows("list_items", "WHERE tmdb_id = 1");
    expect(row).toMatchObject({ poster_path: "/p.jpg", backdrop_path: "/b.jpg", vote_average: 7, release_date: "2020-02-03" });
  });
});
