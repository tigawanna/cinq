import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  BackupError,
  parseBackup,
  serializeBackup,
} from "@/data-access-layer/watchlist/backup-format";
import {
  allWatchlistItems,
  closeDb,
  db,
  ensureDb,
  mergeIntoWatchlist,
  toggleWatchlist,
} from "@/data-access-layer/watchlist/db";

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
const titles = async () => (await allWatchlistItems()).map((item) => item.title).sort();

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "cinq-watchlist-"));
});
afterEach(async () => {
  await closeDb();
  rmSync(dir, { recursive: true });
});

describe("watchlist", () => {
  it("survives a restart, and keeps a movie and a show with the same id apart", async () => {
    await toggleWatchlist(dune);
    await toggleWatchlist(show);
    await closeDb();
    expect(await titles()).toEqual(["Dune", "Show"]);
    await toggleWatchlist(dune);
    await closeDb();
    expect(await titles()).toEqual(["Show"]);
  });

  it("records every change as an event for a later sync", async () => {
    await toggleWatchlist(dune);
    await toggleWatchlist(dune);
    await closeDb();
    await ensureDb();
    expect(db.collections.outbox.toArray.map((event) => event.type).sort()).toEqual([
      "delete",
      "insert",
    ]);
  });

  it("handles a double tap", async () => {
    await ensureDb();
    await Promise.all([toggleWatchlist(dune), toggleWatchlist(dune)]);
    expect(await titles()).toEqual([]);
  });
});

describe("export and import", () => {
  it("round-trips to another phone and merges without touching what is there", async () => {
    await toggleWatchlist(dune);
    await toggleWatchlist(show);
    const file = serializeBackup(await allWatchlistItems());
    const original = await allWatchlistItems();

    await closeDb();
    rmSync(dir, { recursive: true });
    dir = mkdtempSync(join(tmpdir(), "cinq-watchlist-"));
    await toggleWatchlist({ ...dune, title: "Already here" });

    expect(await mergeIntoWatchlist(parseBackup(file))).toEqual({ added: 1, skipped: 1 });
    expect(await titles()).toEqual(["Already here", "Show"]);
    const copied = (await allWatchlistItems()).find((item) => item.title === "Show");
    expect(copied).toMatchObject(original.find((item) => item.title === "Show")!);
    expect(await mergeIntoWatchlist(parseBackup(file))).toEqual({ added: 0, skipped: 2 });
  });

  it("imports a large list in one go, and it is still there after a restart", async () => {
    await toggleWatchlist(dune);
    const [item] = await allWatchlistItems();
    const many = Array.from({ length: 200 }, (_, i) => ({ ...item!, id: i + 1, title: `T${i}` }));
    const { added } = await mergeIntoWatchlist(parseBackup(serializeBackup(many)));
    expect(added).toBe(199);
    await closeDb();
    expect(await allWatchlistItems()).toHaveLength(200);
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
