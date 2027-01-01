import { join } from "node:path";
import { app } from "@cinq/db/jazz";
import type { Db } from "jazz-tools";
import { createJazzClient } from "jazz-tools/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { readLibrary, toLibraryData } from "@/data-access-layer/library/library";
import { readSettings } from "@/data-access-layer/library/settings/settings-rows";
import { openFakeSqlite, temporaryFolder } from "./fake-sqlite";

const phone = vi.hoisted(() => ({
  storage: new Map<string, string>(),
  openFile: (_name: string): unknown => undefined,
  openJazz: async (): Promise<unknown> => undefined,
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => phone.storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void phone.storage.set(key, value),
    removeItem: async (key: string) => void phone.storage.delete(key),
  },
}));
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: async (name: string) => phone.openFile(name) }));
vi.mock("@/data-access-layer/library/from-jazz/session", () => ({ openPhoneStore: () => phone.openJazz() }));

/** Jazz as the phone has it, in memory. */
async function openJazz() {
  let key: string | null = null;
  const store = { read: async () => key, update: async (change: (now: string | null) => string | null) => void (key = change(key)) };
  const session = await createJazzClient({
    serverUrl: null,
    initial: "device",
    store,
    client: () => import("jazz-tools/local-first"),
    driver: { type: "memory" },
  });
  return { db: session.db, account: session.getSnapshot().user!.accountId, close: () => session.close() };
}

let jazz: Awaited<ReturnType<typeof openJazz>>;
let files: ReturnType<typeof temporaryFolder>;
let jazzOpened: number;
/** Set it to make the phone fail while rows of this table are stored. */
let failAt: string | null;
const opened: { closeAsync: () => Promise<void> }[] = [];

beforeEach(async () => {
  jazz = await openJazz();
  files = temporaryFolder();
  jazzOpened = 0;
  failAt = null;
  phone.storage.clear();
  phone.openJazz = async () => {
    jazzOpened += 1;
    return { ...jazz, close: async () => undefined };
  };
  phone.openFile = (name) => {
    const sqlite = openFakeSqlite(join(files.folder, name));
    const transaction = sqlite.withExclusiveTransactionAsync;
    sqlite.withExclusiveTransactionAsync = (task) =>
      transaction(async (tx) => {
        const run = tx.runAsync;
        tx.runAsync = ((sql: string, params: string[]) => {
          if (failAt && sql.includes(`INTO ${failAt} `)) throw new Error("the phone ran out of battery");
          return run(sql, params);
        }) as typeof run;
        await task(tx);
      });
    opened.push(sqlite);
    return sqlite;
  };
});
afterEach(async () => {
  for (const sqlite of opened.splice(0)) await sqlite.closeAsync().catch(() => undefined);
  await jazz.close();
  files.remove();
});

/** As if the app starts: nothing of an earlier start is in memory. */
async function start() {
  vi.resetModules();
  const { openLibrary } = await import("@/data-access-layer/library/database/open-library");
  return openLibrary();
}

const at = (day: number) => new Date(Date.UTC(2026, 0, day));
type Write = Parameters<Parameters<Db["transaction"]>[0]>[0];
const write = async (work: (tx: Write) => void) => {
  await (await jazz.db.transaction(async (tx) => work(tx))).wait({ tier: "local" });
};

const title = { title: "Dune", poster_path: "/p.jpg", backdrop_path: null, release_date: "2021-09-15", vote_average: 7.8 };
const season = { episodes: [], watched_at: [], trakt_sent: [], trakt_seen: [], trakt_removed: [] };
const facts = { media_type: "tv", tmdb_id: 5, title: "Show", region: "KE", refresh_after: at(9) } as const;

/** One of everything, with the double rows that Jazz could have. */
async function fillJazz() {
  await write((tx) => {
    const unnamed = tx.insert(app.watchlists, { key: "watchlist", created_at: new Date(0) });
    const weekend = tx.insert(app.watchlists, { key: "weekend-id", name: "Weekend", created_at: at(2) });
    tx.insert(app.watchlist_items, { list_id: unnamed.id, tmdb_id: 1, media_type: "movie", ...title, added_at: at(3) });
    tx.insert(app.watchlist_items, { list_id: unnamed.id, tmdb_id: 1, media_type: "movie", ...title, added_at: at(3) });
    tx.insert(app.watchlist_items, { list_id: weekend.id, tmdb_id: 1, media_type: "tv", ...title, title: "Show", added_at: at(4) });
    tx.insert(app.watched_seasons, {
      ...season,
      show_id: 5,
      season: 1,
      episodes: [1, 2, 3, 4],
      watched_at: [at(1), at(2), at(3), at(4)],
      trakt_sent: [2],
      trakt_seen: [3],
      // 4 was unticked and ticked again, and 9 was unticked. Trakt has both.
      trakt_removed: [4, 9],
    });
    tx.insert(app.watched_seasons, { ...season, show_id: 5, season: 1, episodes: [1], watched_at: [at(8)] });
    // From a version that had a row per episode.
    tx.insert(app.watched_episodes, { show_id: 5, season: 2, episode: 1, watched_at: at(5), trakt: "seen" });
    tx.insert(app.watched_episodes, { show_id: 5, season: 1, episode: 3, watched_at: at(3), trakt: null });
  });
  await write((tx) => {
    tx.insert(app.watched_movies, { tmdb_id: 1, watched_at: at(5), trakt: "seen" });
    tx.insert(app.watched_movies, { tmdb_id: 2, watched_at: at(6) });
    tx.insert(app.watched_movies, { tmdb_id: 3, watched_at: at(6), trakt: "removed" });
    tx.insert(app.muted_titles, { tmdb_id: 1, media_type: "tv", muted_at: at(6) });
    tx.insert(app.settings, { accent: "teal", appearance: "dark", dynamic_color: false, region: "KE", share_text: "{title}!", changed_at: at(1) });
    tx.insert(app.catalogue_titles, { ...facts, refreshed_at: at(1), title: "Old name" });
    tx.insert(app.catalogue_titles, { ...facts, refreshed_at: at(2) });
    const episodes = [{ episode: 1, name: "Pilot", air_date: "2026-01-01", runtime: null }];
    const row = { show_id: 5, season: 1, name: "Season 1", episode_count: 1, air_date: "2026-01-01" };
    tx.insert(app.catalogue_seasons, { ...row, is_loaded: false, episodes: [] });
    tx.insert(app.catalogue_seasons, { ...row, is_loaded: true, episodes });
  });
}

it("copies everything out of Jazz, and keeps what Trakt knows", async () => {
  await fillJazz();
  const db = await start();
  expect(db.id).toBe(jazz.account);
  expect((await db.rows("lists")).sort((a, b) => a.created_at - b.created_at)).toEqual([
    { id: "watchlist", name: null, created_at: 0 },
    { id: "weekend-id", name: "Weekend", created_at: at(2).getTime() },
  ]);
  expect(await db.rows("list_items", "ORDER BY added_at")).toEqual([
    { list_id: "watchlist", tmdb_id: 1, media_type: "movie", ...title, added_at: at(3).getTime() },
    { list_id: "weekend-id", tmdb_id: 1, media_type: "tv", ...title, title: "Show", added_at: at(4).getTime() },
  ]);
  const episodes = (await db.rows("watched_episodes")).map((row) => [row.season, row.episode, row.watched_at, row.trakt]);
  expect(episodes).toEqual([
    [1, 1, at(8).getTime(), null],
    [1, 2, at(2).getTime(), "sent"],
    [1, 3, at(3).getTime(), "seen"],
    [1, 4, at(4).getTime(), "sent"],
    [1, 9, 0, "removed"],
    [2, 1, at(5).getTime(), "seen"],
  ]);
  expect((await db.rows("watched_movies")).map((row) => [row.tmdb_id, row.trakt])).toEqual([[1, "seen"], [2, null], [3, "removed"]]);
  expect(await readSettings(db)).toEqual({ accent: "teal", appearance: "dark", dynamicColor: false, region: "KE", shareText: "{title}!" });
  const library = await readLibrary(db);
  expect([...library.muted.keys()]).toEqual(["tv:1"]);
  expect(library.titles.get("tv:5")).toMatchObject({ title: "Show", refreshed_at: at(2).getTime(), refresh_after: at(9).getTime() });
  expect(library.seasons.get(5)).toMatchObject([{ is_loaded: true, episodes: [{ name: "Pilot", runtime: null }] }]);
});

it("does it once, and doesn't open Jazz after that", async () => {
  await fillJazz();
  const first = toLibraryData(await readLibrary(await start()));
  await write((tx) => void tx.insert(app.watched_movies, { tmdb_id: 77, watched_at: at(7) }));
  const second = toLibraryData(await readLibrary(await start()));
  expect(jazzOpened).toBe(1);
  expect(second).toEqual(first);
});

it("starts again when it stopped halfway, and shows nothing of the first try", async () => {
  await fillJazz();
  failAt = "watched_movies";
  await expect(start()).rejects.toThrow("battery");
  const sqlite = openFakeSqlite(join(files.folder, "cinq-library.db"));
  expect(await sqlite.getAllAsync("SELECT id FROM lists")).toEqual([]);
  await sqlite.closeAsync();
  failAt = null;
  const db = await start();
  expect(jazzOpened).toBe(2);
  expect(await db.rows("lists")).toHaveLength(2);
  expect(await db.rows("watched_movies")).toHaveLength(3);
});

it("says so when Jazz doesn't open, instead of starting empty, and can try again", async () => {
  await fillJazz();
  const openJazzAgain = phone.openJazz;
  phone.openJazz = async () => {
    throw new Error("Jazz didn't open.");
  };
  vi.resetModules();
  const { openLibrary } = await import("@/data-access-layer/library/database/open-library");
  await expect(openLibrary()).rejects.toThrow("Jazz didn't open");
  phone.openJazz = openJazzAgain;
  expect(await (await openLibrary()).rows("lists")).toHaveLength(2);
});

it("starts empty on a new phone, and takes settings along from before Jazz", async () => {
  phone.storage.set("theme-settings", JSON.stringify({ state: { appearance: "dark", accent: "lime" } }));
  const db = await start();
  expect(toLibraryData(await readLibrary(db))).toEqual({ lists: [], items: [], watched_episodes: [], watched_movies: [], muted_titles: [] });
  expect(await readSettings(db)).toMatchObject({ appearance: "dark", accent: "lime" });
});

it("copies a large library", async () => {
  const SEASONS = 300;
  const numbers = Array.from({ length: 40 }, (_, index) => index + 1);
  for (let start = 0; start < SEASONS; start += 50) {
    await write((tx) => {
      for (let show_id = start; show_id < start + 50; show_id += 1) {
        tx.insert(app.watched_seasons, { ...season, show_id, season: 1, episodes: numbers, watched_at: numbers.map(() => at(1)), trakt_seen: numbers });
      }
    });
  }
  expect(await (await start()).rows("watched_episodes", "WHERE trakt = 'seen'")).toHaveLength(SEASONS * 40);
});
