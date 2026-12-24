import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  DEFAULT_LIST_ID,
  summarizeLists,
  watchlistKey,
  type Watchlist,
  type WatchlistItem,
} from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import { parseBackup, serializeBackup } from "@/data-access-layer/event-sourced/backup/format";
import * as oldLibrary from "@/data-access-layer/event-sourced/collection";
import * as oldRows from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import { createSqliteDbHandle, listsDb, type SqliteDb } from "@/data-access-layer/event-sourced-sqlite/database";
import {
  createWatchlist,
  deleteWatchlist,
  LIST_SUMMARIES_SQL,
  mergeLibrary,
  mergeWatchlists,
  readLibrary,
  readListItems,
  readListSummaries,
  readWatchlists,
  renameWatchlist,
  toggleInList,
} from "@/data-access-layer/event-sourced-sqlite/watchlist-rows";
import type { MediaLike } from "@/types/unified-media";

let dir: string;
const fake = await vi.hoisted(async () => (await import("./fake-expo-sqlite")).createFakeExpoSqlite());
vi.mock("expo-sqlite", () => fake.sqlite);
vi.mock("expo-file-system", () => fake.fileSystem);

const handle = createSqliteDbHandle("trial.sqlite");
let db: SqliteDb;

const dune: MediaLike = { id: 1, media_type: "movie", title: "Dune", poster_path: "/p.jpg", backdrop_path: null };
const show: MediaLike = { id: 1, media_type: "tv", name: "Show", poster_path: null, backdrop_path: null };
const toggle = (media: MediaLike, listId = DEFAULT_LIST_ID) => toggleInList({ db, media, listId });
const saved = () => Object.fromEntries(db.savedTitles.getSnapshot());
const summaries = () => readListSummaries(db);

async function reopen() {
  await handle.close();
  db = await handle.ensureDb();
}

beforeEach(async () => {
  dir = fake.files.directory = mkdtempSync(join(tmpdir(), "cinq-sqlite-"));
  db = await handle.ensureDb();
});
afterEach(async () => {
  fake.failing.table = null;
  await handle.close();
  rmSync(dir, { recursive: true });
});

it("survives a restart, and keeps a movie and a show with the same id apart", async () => {
  await toggle(dune);
  await toggle(show);
  await reopen();
  expect(saved()).toEqual({ "movie:1": [DEFAULT_LIST_ID], "tv:1": [DEFAULT_LIST_ID] });
  await toggle(dune);
  await reopen();
  expect(saved()).toEqual({ "tv:1": [DEFAULT_LIST_ID] });
});

it("shows a tap at once, handles a double tap, and records both events", async () => {
  const first = toggle(dune);
  expect(saved()).toEqual({ "movie:1": [DEFAULT_LIST_ID] });
  await Promise.all([first, toggle(show), toggle(show)]);
  expect(saved()).toEqual({ "movie:1": [DEFAULT_LIST_ID] });
  await reopen();
  expect(saved()).toEqual({ "movie:1": [DEFAULT_LIST_ID] });
  expect((await db.events.pendingEvents()).map((event) => event.key)).toContain("watchlist/movie:1");
});

it("takes a tap back when it can't be stored", async () => {
  await toggle(show);
  fake.failing.table = "watchlist_items";
  await expect(toggle(dune)).rejects.toThrow("disk full");
  expect(saved()).toEqual({ "tv:1": [DEFAULT_LIST_ID] });
});

it("creates, renames and deletes lists, but keeps the default one", async () => {
  await toggle(dune);
  const weekend = await createWatchlist({ db, name: "Weekend", media: dune });
  expect(saved()).toEqual({ "movie:1": [DEFAULT_LIST_ID, weekend.id] });
  await renameWatchlist({ db, id: DEFAULT_LIST_ID, name: "To watch" });
  await renameWatchlist({ db, id: DEFAULT_LIST_ID, name: "Later" });
  await deleteWatchlist({ db, id: weekend.id });
  await reopen();
  expect(summaries()).toMatchObject([{ id: DEFAULT_LIST_ID, name: "Later", count: 1, posters: ["/p.jpg"] }]);
  expect(saved()).toEqual({ "movie:1": [DEFAULT_LIST_ID] });
  await expect(deleteWatchlist({ db, id: DEFAULT_LIST_ID })).rejects.toThrow();
});

it("imports what is missing and leaves the rest alone", async () => {
  await toggle({ ...dune, title: "Already here" });
  const { items } = readWatchlists(db);
  const many = Array.from({ length: 1200 }, (_, index) => ({
    ...items[0],
    id: index + 1,
    key: watchlistKey("movie", index + 1, DEFAULT_LIST_ID),
    title: `T${index}`,
  }));
  const incoming = { lists: [{ id: "a", name: "A", created_at: 1 }], items: many };
  expect(await mergeWatchlists({ db, incoming })).toEqual({ lists: 1, added: 1199, skipped: 1 });
  expect(await mergeWatchlists({ db, incoming })).toEqual({ lists: 0, added: 0, skipped: 1200 });
  await reopen();
  const stored = readWatchlists(db);
  expect(stored.items).toHaveLength(1200);
  expect(stored.items.find((item) => item.id === 1)?.title).toBe("Already here");
});

it("moves what was watched with the export file, and imports it once", async () => {
  await toggle(show);
  const watched_at = 5;
  const progress = {
    watched_episodes: [{ show_id: 1, season: 1, episode: 2, watched_at }],
    watched_movies: [{ id: 9, watched_at }],
    muted_titles: [{ id: 1, media_type: "tv" as const, muted_at: 6 }],
  };
  await mergeLibrary({ db, incoming: { lists: [], items: [], ...progress } });
  const incoming = parseBackup(serializeBackup(readLibrary(db)));
  expect(incoming).toMatchObject(progress);
  expect(await mergeLibrary({ db, incoming })).toEqual({ lists: 0, added: 0, skipped: 1, watched: 0 });
  // A file from before there was progress.
  const old = parseBackup(JSON.stringify({ format: "cinq-watchlist", version: 2, exported_at: "", lists: [], items: [] }));
  expect(old).toMatchObject({ watched_episodes: [], watched_movies: [], muted_titles: [] });
});

it("summarizes and lists titles exactly as the app does now", async () => {
  const lists: Watchlist[] = Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, name: `L${i}`, created_at: i + 1 }));
  const items: WatchlistItem[] = Array.from({ length: 400 }, (_, i) => {
    // The last two lists stay empty.
    const list_id = i % 11 === 10 ? DEFAULT_LIST_ID : `l${(i * i) % 10}`;
    return {
      key: watchlistKey("movie", i, list_id),
      list_id,
      id: i,
      media_type: "movie",
      title: `T${i}`,
      poster_path: i % 5 === 0 ? null : `/${i}.jpg`,
      backdrop_path: null,
      release_date: null,
      vote_average: null,
      added_at: 1_000 + ((i * 7919) % 100_003),
    };
  });
  await mergeWatchlists({ db, incoming: { lists, items } });
  const newestFirst = [...items].sort((a, b) => b.added_at - a.added_at);
  expect(summaries()).toEqual(summarizeLists(lists, newestFirst));

  const list = db.live(["watchlist_items"], () => readListItems(db, "l1"));
  const wanted = newestFirst.filter((item) => item.list_id === "l1");
  expect(list.getSnapshot()).toEqual(wanted);
  expect(list.getSnapshot()).toBe(list.getSnapshot());

  const onChange = vi.fn();
  const stop = list.subscribe(onChange);
  await renameWatchlist({ db, id: "l1", name: "Other table" });
  expect(onChange).not.toHaveBeenCalled();
  await toggle({ ...dune, id: 5000 }, "l1");
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(list.getSnapshot()[0]?.id).toBe(5000);
  stop();
  await toggle({ ...dune, id: 5001 }, "l1");
  expect(onChange).toHaveBeenCalledTimes(1);
});

it("reads through the index", () => {
  for (const query of [
    LIST_SUMMARIES_SQL,
    "SELECT * FROM watchlist_items WHERE list_id = 'a' ORDER BY added_at DESC",
  ]) {
    const plan = db.db.all<{ detail: string }>(sql.raw(`EXPLAIN QUERY PLAN ${query}`));
    const steps = plan.map(({ detail }) => detail).join("\n");
    expect(steps).toContain("watchlist_items_by_list");
    expect(steps).not.toMatch(/SCAN (i|watchlist_items)\b/);
    if (query !== LIST_SUMMARIES_SQL) expect(steps).not.toContain("TEMP B-TREE");
  }
});

describe("moving over from the old library", () => {
  afterEach(() => listsDb.close());

  it("copies lists and titles once, and leaves the old file alone", async () => {
    await oldLibrary.ensureDb();
    const old = oldLibrary.db;
    const { id } = await oldRows.createWatchlist({ db: old, name: "Weekend", media: dune });
    await oldRows.toggleInList({ db: old, media: show, listId: DEFAULT_LIST_ID });
    await oldRows.toggleInList({ db: old, media: dune, listId: DEFAULT_LIST_ID });
    const before = { lists: old.collections.watchlists.toArray, items: old.collections.watchlist_items.toArray };
    await oldLibrary.close();

    const sortKey = <T extends object>(rows: T[]) => rows.map((row) => JSON.stringify(Object.entries(row).sort())).sort();
    const plain = <T extends object>(rows: T[]) =>
      rows.map((row) => Object.fromEntries(Object.entries(row).filter(([name]) => !name.startsWith("$"))));
    const moved = await listsDb.ensureDb();
    const now = readWatchlists(moved);
    expect(sortKey(now.lists)).toEqual(sortKey(plain(before.lists)));
    expect(sortKey(now.items)).toEqual(sortKey(plain(before.items)));
    // Recorded, so that a later sync sends them.
    expect(await moved.events.pendingEvents()).toHaveLength(4);

    await deleteWatchlist({ db: moved, id });
    await listsDb.close();
    const again = await listsDb.ensureDb();
    expect(readWatchlists(again).lists).toEqual([]);

    await oldLibrary.ensureDb();
    expect(oldLibrary.db.collections.watchlist_items.toArray).toHaveLength(3);
    await oldLibrary.close();
  });

  it("does not create the old file on a new phone", async () => {
    await listsDb.ensureDb();
    expect(existsSync(join(dir, "cinq.sqlite"))).toBe(false);
  });

  it("starts empty when the old file was never filled", async () => {
    fake.sqlite.openDatabaseSync("cinq.sqlite").closeSync();
    expect(readWatchlists(await listsDb.ensureDb())).toMatchObject({ lists: [], items: [] });
  });

  it("copies nothing when it fails halfway, and tries again", async () => {
    await oldLibrary.ensureDb();
    await oldRows.createWatchlist({ db: oldLibrary.db, name: "Weekend", media: dune });
    await oldLibrary.close();
    fake.failing.table = "watchlist_items";
    await expect(listsDb.ensureDb()).rejects.toThrow("disk full");
    fake.failing.table = null;
    expect(readWatchlists(await listsDb.ensureDb())).toMatchObject({ lists: [{ name: "Weekend" }], items: [{ title: "Dune" }] });
  });
});
