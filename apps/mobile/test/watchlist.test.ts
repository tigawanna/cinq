import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  BackupError,
  parseBackup,
  serializeBackup,
} from "@/data-access-layer/event-sourced/backup/format";
import { close, db, ensureDb } from "@/data-access-layer/event-sourced/collection";
import {
  createWatchlist,
  DEFAULT_LIST_ID,
  deleteWatchlist,
  mergeWatchlists,
  renameWatchlist,
  summarizeLists,
  toggleInList,
  type WatchlistItem,
} from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import type { MediaLike } from "@/types/unified-media";

/** expo-sqlite's async API over Node's SQLite, so the real Expo driver runs. */
let dir: string;
vi.mock("expo-sqlite", () => ({
  openDatabaseAsync: async (name: string) => {
    const sqlite = new DatabaseSync(join(dir, name));
    const api = {
      execAsync: async (sql: string) => sqlite.exec(sql),
      getAllAsync: async (sql: string, params: SQLInputValue[] = []) =>
        sqlite.prepare(sql).all(...params),
      runAsync: async (sql: string, params: SQLInputValue[] = []) =>
        sqlite.prepare(sql).run(...params),
      withExclusiveTransactionAsync: async (task: (tx: unknown) => Promise<void>) => {
        sqlite.exec("BEGIN");
        try {
          await task(api);
          sqlite.exec("COMMIT");
        } catch (error) {
          sqlite.exec("ROLLBACK");
          throw error;
        }
      },
      closeAsync: async () => sqlite.close(),
    };
    return api;
  },
}));

const dune = {
  id: 1,
  media_type: "movie" as const,
  title: "Dune",
  poster_path: "/p.jpg",
  backdrop_path: null,
  release_date: "2021-09-15",
  vote_average: 7.8,
};
const show = { id: 1, media_type: "tv" as const, name: "Show", poster_path: null, backdrop_path: null };
const toggleDefault = (media: MediaLike) => toggleInList({ db, media, listId: DEFAULT_LIST_ID });
const allItems = () => db.collections.watchlist_items.toArray;
const backup = () => serializeBackup({ lists: db.collections.watchlists.toArray, items: allItems() });
const summaries = () =>
  summarizeLists(
    db.collections.watchlists.toArray,
    allItems().sort((a, b) => b.added_at - a.added_at),
  );
const titles = () => allItems().map((item) => item.title).sort();

async function reopen() {
  await close();
  await ensureDb();
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "cinq-watchlist-"));
  await ensureDb();
});
afterEach(async () => {
  await close();
  rmSync(dir, { recursive: true });
});

describe("watchlist", () => {
  it("survives a restart, and keeps a movie and a show with the same id apart", async () => {
    await toggleDefault(dune);
    await toggleDefault(show);
    await reopen();
    expect(titles()).toEqual(["Dune", "Show"]);
    await toggleDefault(dune);
    await reopen();
    expect(titles()).toEqual(["Show"]);
  });

  it("records every change as an event for a later sync", async () => {
    await toggleDefault(dune);
    await toggleDefault(dune);
    await reopen();
    expect(db.collections.outbox.toArray.map((event) => event.type).sort()).toEqual([
      "delete",
      "insert",
    ]);
  });

  it("handles a double tap", async () => {
    await Promise.all([toggleDefault(dune), toggleDefault(dune)]);
    expect(titles()).toEqual([]);
  });
});

describe("named lists", () => {
  it("keeps the same title in two lists apart, across a restart", async () => {
    const weekend = await createWatchlist({ db, name: "Weekend", media: dune });
    await toggleDefault(dune);
    await reopen();
    expect(allItems()).toHaveLength(2);
    await toggleInList({ db, media: dune, listId: weekend.id });
    expect(allItems().map((item) => item.list_id)).toEqual([DEFAULT_LIST_ID]);
  });

  it("always has the default list, which can be renamed but not deleted", async () => {
    expect(summaries()).toMatchObject([{ id: DEFAULT_LIST_ID, name: "Watchlist", count: 0 }]);
    await renameWatchlist({ db, id: DEFAULT_LIST_ID, name: "To watch" });
    await renameWatchlist({ db, id: DEFAULT_LIST_ID, name: "Later" });
    await reopen();
    expect(summaries()).toMatchObject([{ id: DEFAULT_LIST_ID, name: "Later" }]);
    await expect(deleteWatchlist({ db, id: DEFAULT_LIST_ID })).rejects.toThrow();
  });

  it("deletes a list with its titles and leaves the others alone", async () => {
    await toggleDefault(dune);
    const weekend = await createWatchlist({ db, name: "Weekend", media: dune });
    await toggleInList({ db, media: show, listId: weekend.id });
    await deleteWatchlist({ db, id: weekend.id });
    await reopen();
    expect(summaries().map((list) => [list.id, list.count])).toEqual([[DEFAULT_LIST_ID, 1]]);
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
      { id: DEFAULT_LIST_ID, count: 0, last_added_at: null },
    ]);
  });
});

describe("export and import", () => {
  it("brings named lists along", async () => {
    await createWatchlist({ db, name: "Weekend", media: dune });
    const file = backup();
    await close();
    rmSync(dir, { recursive: true });
    dir = mkdtempSync(join(tmpdir(), "cinq-watchlist-"));
    await ensureDb();
    expect(await mergeWatchlists({ db, incoming: parseBackup(file) })).toEqual({ lists: 1, added: 1, skipped: 0 });
    expect(summaries()).toMatchObject([{ name: "Weekend", count: 1 }, { id: DEFAULT_LIST_ID }]);
  });

  it("still reads files from before there were named lists", async () => {
    await toggleDefault(dune);
    const { lists: _, ...old } = JSON.parse(backup());
    const parsed = parseBackup(JSON.stringify({ ...old, version: 1 }));
    expect(parsed).toMatchObject({ lists: [], items: [{ title: "Dune", list_id: DEFAULT_LIST_ID }] });
  });

  it("round-trips to another phone and merges without touching what is there", async () => {
    await toggleDefault(dune);
    await toggleDefault(show);
    const file = backup();
    const original = allItems();

    await close();
    rmSync(dir, { recursive: true });
    dir = mkdtempSync(join(tmpdir(), "cinq-watchlist-"));
    await ensureDb();
    await toggleDefault({ ...dune, title: "Already here" });

    expect(await mergeWatchlists({ db, incoming: parseBackup(file) })).toEqual({ lists: 0, added: 1, skipped: 1 });
    expect(titles()).toEqual(["Already here", "Show"]);
    const copied = (allItems()).find((item) => item.title === "Show");
    expect(copied).toMatchObject(original.find((item) => item.title === "Show")!);
    expect(await mergeWatchlists({ db, incoming: parseBackup(file) })).toEqual({ lists: 0, added: 0, skipped: 2 });
  });

  it("imports a large list in one go, and it is still there after a restart", async () => {
    await toggleDefault(dune);
    const [item] = allItems();
    const many = Array.from({ length: 200 }, (_, i) => ({ ...item!, id: i + 1, title: `T${i}` }));
    const { added } = await mergeWatchlists({
      db,
      incoming: parseBackup(serializeBackup({ lists: [], items: many })),
    });
    expect(added).toBe(199);
    await reopen();
    expect(allItems()).toHaveLength(200);
  });

  it.each([
    ["not json", "hello", /isn't a Cinq/],
    ["other json", "{}", /isn't a Cinq/],
    [
      "a newer version",
      JSON.stringify({ format: "cinq-watchlist", version: 4, exported_at: "", items: [] }),
      /newer version/,
    ],
    [
      "a damaged item",
      JSON.stringify({ format: "cinq-watchlist", version: 1, exported_at: "", items: [{ id: 1 }] }),
      /damaged/,
    ],
  ])("rejects %s", (_, text, message) => {
    expect(() => parseBackup(text)).toThrow(BackupError);
    expect(() => parseBackup(text)).toThrow(message);
  });
});
