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
  mergeIntoWatchlist,
  toggleWatchlist,
} from "@/data-access-layer/event-sourced/rows/watchlist-rows";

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
const allItems = () => db.collections.watchlist_items.toArray;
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
    await toggleWatchlist({ db, media: dune });
    await toggleWatchlist({ db, media: show });
    await reopen();
    expect(titles()).toEqual(["Dune", "Show"]);
    await toggleWatchlist({ db, media: dune });
    await reopen();
    expect(titles()).toEqual(["Show"]);
  });

  it("records every change as an event for a later sync", async () => {
    await toggleWatchlist({ db, media: dune });
    await toggleWatchlist({ db, media: dune });
    await reopen();
    expect(db.collections.outbox.toArray.map((event) => event.type).sort()).toEqual([
      "delete",
      "insert",
    ]);
  });

  it("handles a double tap", async () => {
    await Promise.all([toggleWatchlist({ db, media: dune }), toggleWatchlist({ db, media: dune })]);
    expect(titles()).toEqual([]);
  });
});

describe("export and import", () => {
  it("round-trips to another phone and merges without touching what is there", async () => {
    await toggleWatchlist({ db, media: dune });
    await toggleWatchlist({ db, media: show });
    const file = serializeBackup(allItems());
    const original = allItems();

    await close();
    rmSync(dir, { recursive: true });
    dir = mkdtempSync(join(tmpdir(), "cinq-watchlist-"));
    await ensureDb();
    await toggleWatchlist({ db, media: { ...dune, title: "Already here" } });

    expect(await mergeIntoWatchlist({ db, incoming: parseBackup(file) })).toEqual({ added: 1, skipped: 1 });
    expect(titles()).toEqual(["Already here", "Show"]);
    const copied = (allItems()).find((item) => item.title === "Show");
    expect(copied).toMatchObject(original.find((item) => item.title === "Show")!);
    expect(await mergeIntoWatchlist({ db, incoming: parseBackup(file) })).toEqual({ added: 0, skipped: 2 });
  });

  it("imports a large list in one go, and it is still there after a restart", async () => {
    await toggleWatchlist({ db, media: dune });
    const [item] = allItems();
    const many = Array.from({ length: 200 }, (_, i) => ({ ...item!, id: i + 1, title: `T${i}` }));
    const { added } = await mergeIntoWatchlist({
      db,
      incoming: parseBackup(serializeBackup(many)),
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
      JSON.stringify({ format: "cinq-watchlist", version: 2, exported_at: "", items: [] }),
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
