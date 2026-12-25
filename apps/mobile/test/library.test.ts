import { app } from "@cinq/db/jazz";
import permissions from "@cinq/db/jazz/permissions" with { type: "json" };
import { QueryClient } from "@tanstack/react-query";
import { startTestJazz, type TestJazz } from "jazz-tools/testing";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BackupError, parseBackup, serializeBackup } from "@/data-access-layer/library/backup/format";
import type { LibraryDb } from "@/data-access-layer/library/jazz";
import { readLibrary, toLibraryData } from "@/data-access-layer/library/library";
import { DEFAULT_LIST_ID, summarizeLists, watchlistKey, type WatchlistItem } from "@/data-access-layer/library/lists";
import {
  setEpisodeWatched,
  setMovieWatched,
  setTitleMuted,
} from "@/data-access-layer/library/progress/watched-rows";
import { groupByTitle } from "@/data-access-layer/library/saved-titles";
import { toggleInListMutation } from "@/data-access-layer/library/watchlist-queries";
import {
  createWatchlist,
  deleteWatchlist,
  mergeLibrary,
  renameWatchlist,
  toggleInList,
} from "@/data-access-layer/library/watchlist-rows";
import type { MediaLike } from "@/types/unified-media";
import { openPhone, type Phone } from "./fake-jazz";

vi.mock("jazz-tools/expo", () => ({}));
vi.mock("@/data-access-layer/auth/auth-api", () => ({}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));
vi.mock("@/data-access-layer/library/backup/file", () => ({}));

const dune: MediaLike = {
  id: 1,
  media_type: "movie",
  title: "Dune",
  poster_path: "/p.jpg",
  backdrop_path: null,
  release_date: "2021-09-15",
  vote_average: 7.8,
};
const show: MediaLike = { id: 1, media_type: "tv", name: "Show", poster_path: null, backdrop_path: null };

const toggle = (db: LibraryDb, media: MediaLike, listId = DEFAULT_LIST_ID) => toggleInList({ db, media, listId });
const saved = async (db: LibraryDb) => Object.fromEntries(groupByTitle((await readLibrary(db)).items));
async function summaries(db: LibraryDb) {
  const { lists, items } = await readLibrary(db);
  return summarizeLists(lists, items);
}

/** What the user did, in an order that doesn't depend on the phone. */
async function contents(db: LibraryDb) {
  const tables = Object.entries(toLibraryData(await readLibrary(db)));
  return Object.fromEntries(tables.map(([table, rows]) => [table, rows.map((row: object) => JSON.stringify(row)).sort()]));
}

/** One of everything, some of it taken back. */
async function useTheApp(db: LibraryDb) {
  await toggle(db, dune);
  await createWatchlist({ db, name: "Weekend", media: show });
  const gone = await createWatchlist({ db, name: "Gone", media: dune });
  await deleteWatchlist({ db, id: gone.id });
  await setEpisodeWatched({ db, showId: 1, season: 1, episode: 3, watched: true });
  await setEpisodeWatched({ db, showId: 1, season: 1, episode: 4, watched: true });
  await setEpisodeWatched({ db, showId: 1, season: 1, episode: 4, watched: false });
  await setMovieWatched({ db, id: 1, watched: true });
  await setTitleMuted({ db, type: "tv", id: 1, muted: true });
}

describe("on this phone", () => {
  let phone: Phone;
  let db: LibraryDb;
  beforeEach(async () => {
    phone = await openPhone();
    db = phone.db;
  });
  afterEach(() => phone.close());

  it("keeps a movie and a show with the same id apart, and saves a title again after taking it out", async () => {
    await toggle(db, dune);
    await toggle(db, show);
    expect(await saved(db)).toEqual({ "movie:1": [DEFAULT_LIST_ID], "tv:1": [DEFAULT_LIST_ID] });
    await toggle(db, dune);
    expect(await saved(db)).toEqual({ "tv:1": [DEFAULT_LIST_ID] });
    await toggle(db, dune);
    const { items } = await readLibrary(db);
    expect(items.find((item) => item.media_type === "movie")).toMatchObject({
      title: "Dune",
      vote_average: 7.8,
      release_date: "2021-09-15",
    });
    expect(await db.db.all(app.watchlists)).toHaveLength(1);
  });

  it("takes a double tap as two taps", async () => {
    const client = new QueryClient();
    const tap = () => client.getMutationCache().build(client, toggleInListMutation(db)).execute({ media: dune, listId: DEFAULT_LIST_ID });
    await Promise.all([tap(), tap()]);
    expect(await saved(db)).toEqual({});
    await Promise.all([tap(), tap(), tap()]);
    expect(await saved(db)).toEqual({ "movie:1": [DEFAULT_LIST_ID] });
  });

  it("creates, renames and deletes lists", async () => {
    expect(await summaries(db)).toMatchObject([{ id: DEFAULT_LIST_ID, name: "Watchlist", count: 0 }]);
    await renameWatchlist({ db, id: DEFAULT_LIST_ID, name: "To watch" });
    await renameWatchlist({ db, id: DEFAULT_LIST_ID, name: "Later" });
    await toggle(db, dune);
    const weekend = await createWatchlist({ db, name: "Weekend", media: dune });
    await toggle(db, show, weekend.id);
    expect((await saved(db))["movie:1"]).toHaveLength(2);
    await deleteWatchlist({ db, id: weekend.id });
    expect(await summaries(db)).toMatchObject([{ id: DEFAULT_LIST_ID, name: "Later", count: 1, posters: ["/p.jpg"] }]);
    expect(await saved(db)).toEqual({ "movie:1": [DEFAULT_LIST_ID] });
    expect(await db.db.all(app.watchlist_items)).toHaveLength(1);
    await expect(toggle(db, dune, weekend.id)).rejects.toThrow("doesn't exist");
  });

  it("deletes the default list too, and only has it again when there is no other", async () => {
    await toggle(db, dune);
    const weekend = await createWatchlist({ db, name: "Weekend", media: show });
    expect(await summaries(db)).toHaveLength(2);
    await deleteWatchlist({ db, id: DEFAULT_LIST_ID });
    expect(await summaries(db)).toMatchObject([{ id: weekend.id, name: "Weekend", count: 1 }]);
    expect(await saved(db)).toEqual({ "tv:1": [weekend.id] });
    // The export file must not bring it back.
    const { lists } = parseBackup(serializeBackup(toLibraryData(await readLibrary(db))));
    expect(lists.map((list) => list.id)).toEqual([weekend.id]);

    await deleteWatchlist({ db, id: weekend.id });
    expect(await summaries(db)).toMatchObject([{ id: DEFAULT_LIST_ID, name: "Watchlist", count: 0 }]);
    await toggle(db, dune);
    expect(await summaries(db)).toMatchObject([{ id: DEFAULT_LIST_ID, count: 1 }]);
  });

  it("keeps the default list next to a new one while something is in it, without a name of its own", async () => {
    await toggle(db, dune);
    await createWatchlist({ db, name: "Weekend" });
    expect((await summaries(db)).map((list) => list.name).sort()).toEqual(["Watchlist", "Weekend"]);
  });

  it("puts the list added to last first, with its newest three posters", () => {
    const item = (list_id: string, id: number, added_at: number) =>
      ({ list_id, id, added_at, poster_path: `/${id}.jpg` }) as WatchlistItem;
    const lists = [
      { id: "old", name: "Old", created_at: 1 },
      { id: "new", name: "New", created_at: 2 },
    ];
    const items = [item("old", 9, 90), item("old", 8, 80), item("old", 7, 70), item("old", 6, 60), item("new", 5, 50)];
    expect(summarizeLists(lists, items)).toMatchObject([
      { id: "old", count: 4, last_added_at: 90, posters: ["/9.jpg", "/8.jpg", "/7.jpg"] },
      { id: "new", count: 1 },
    ]);
    expect(summarizeLists([], [])).toMatchObject([{ id: DEFAULT_LIST_ID, count: 0, last_added_at: null }]);
  });
});

describe("export and import", () => {
  const phones: Phone[] = [];
  const open = async () => {
    const phone = await openPhone();
    phones.push(phone);
    return phone.db;
  };
  afterEach(async () => {
    for (const phone of phones.splice(0)) await phone.close();
  });
  const exportFrom = async (db: LibraryDb) => serializeBackup(toLibraryData(await readLibrary(db)));

  it("moves everything to another phone, once", async () => {
    const [one, two] = [await open(), await open()];
    await useTheApp(one);
    await renameWatchlist({ db: one, id: DEFAULT_LIST_ID, name: "Later" });
    const incoming = parseBackup(await exportFrom(one));
    expect(await mergeLibrary({ db: two, incoming })).toEqual({ lists: 2, added: 2, skipped: 0, watched: 2 });
    expect(await contents(two)).toEqual(await contents(one));
    expect(await mergeLibrary({ db: two, incoming })).toEqual({ lists: 0, added: 0, skipped: 2, watched: 0 });
    expect(await contents(two)).toEqual(await contents(one));
  });

  it("adds a large list and leaves what is there alone", async () => {
    const db = await open();
    await toggle(db, { ...dune, title: "Already here" });
    const [item] = (await readLibrary(db)).items;
    const items = Array.from({ length: 1200 }, (_, index) => ({
      ...item!,
      id: index + 1,
      key: watchlistKey("movie", index + 1, DEFAULT_LIST_ID),
      title: `T${index}`,
    }));
    const progress = { watched_episodes: [], watched_movies: [], muted_titles: [] };
    expect(await mergeLibrary({ db, incoming: { lists: [], items, ...progress } })).toMatchObject({ added: 1199, skipped: 1 });
    const stored = (await readLibrary(db)).items;
    expect(stored).toHaveLength(1200);
    expect(stored.find((each) => each.id === 1)?.title).toBe("Already here");
  });

  it("still reads files from before there were named lists or progress", async () => {
    const db = await open();
    await toggle(db, dune);
    const { format, exported_at, items } = JSON.parse(await exportFrom(db));
    expect(parseBackup(JSON.stringify({ format, exported_at, items, version: 1 }))).toMatchObject({
      lists: [],
      items: [{ title: "Dune", list_id: DEFAULT_LIST_ID }],
      watched_episodes: [],
      watched_movies: [],
      muted_titles: [],
    });
  });

  it.each([
    ["not json", "hello", /isn't a Cinq/],
    ["other json", "{}", /isn't a Cinq/],
    ["a newer version", JSON.stringify({ format: "cinq-watchlist", version: 4, exported_at: "", items: [] }), /newer version/],
    ["a damaged item", JSON.stringify({ format: "cinq-watchlist", version: 1, exported_at: "", items: [{ id: 1 }] }), /damaged/],
  ])("rejects %s", (_, text, message) => {
    expect(() => parseBackup(text)).toThrow(BackupError);
    expect(() => parseBackup(text)).toThrow(message);
  });
});

/** For later: the app has no server yet. */
describe("with a server", () => {
  let server: TestJazz;
  const phones: Phone[] = [];
  beforeAll(async () => {
    server = await startTestJazz({ app, permissions });
  });
  afterAll(() => server.stop());
  afterEach(async () => {
    for (const phone of phones.splice(0)) await phone.close();
  });
  async function signIn(user: string) {
    const phone = await openPhone({ url: server.url, token: server.bearer(user) });
    phones.push(phone);
    return phone.db;
  }
  const inSync = (one: LibraryDb, two: LibraryDb) =>
    vi.waitFor(async () => expect(await contents(one)).toEqual(await contents(two)), { timeout: 5000, interval: 50 });

  it("two phones of one account end up the same", async () => {
    const [one, two] = [await signIn("ann"), await signIn("ann")];
    // Both save the same title before they hear from each other.
    await Promise.all([useTheApp(one), toggle(two, dune)]);
    await setEpisodeWatched({ db: two, showId: 9, season: 1, episode: 1, watched: true });
    await vi.waitFor(async () => {
      for (const db of [one, two]) {
        const { items, lists, watchedEpisodes } = await readLibrary(db);
        expect(items.map((item) => item.title).sort()).toEqual(["Dune", "Show"]);
        expect(lists.map((list) => list.name).sort()).toEqual(["Watchlist", "Weekend"]);
        expect([...watchedEpisodes.keys()].sort()).toEqual([1, 9]);
      }
    }, 5000);

    // Taking it out removes it everywhere, also if both had added it.
    await toggle(two, dune);
    await vi.waitFor(async () => expect(Object.keys(await saved(one))).toEqual(["tv:1"]), 5000);
    await toggle(one, dune);
    await inSync(one, two);
    expect((await readLibrary(two)).items).toHaveLength(2);
  });

  it("leaves public lists of other people out of the library", async () => {
    const [eve, finn] = [await signIn("eve"), await signIn("finn")];
    await createWatchlist({ db: eve, name: "Everyone", media: dune });
    const [row] = await eve.db.all(app.watchlists);
    await eve.db.update(app.watchlists, row!.id, { visibility: "public" }).wait({ tier: "global" });
    expect(await finn.db.all(app.watchlists, { tier: "remote" })).toHaveLength(1);
    expect(await readLibrary(finn)).toMatchObject({ lists: [], items: [] });
  });
});
