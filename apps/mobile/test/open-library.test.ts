import { mkdtempSync, rmSync, unlinkSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { createWatchlist, shareWatchlist } from "@/data-access-layer/library/watchlist-rows";
import { changeSettings } from "@/data-access-layer/library/settings/settings-rows";
import { fakeExpoSqlite } from "./fake-sqlite";

const files = vi.hoisted(() => ({ folder: "" }));
vi.mock("expo-sqlite", () => ({
  openDatabaseSync: (name: string, options?: object, directory?: string) =>
    fakeExpoSqlite(files.folder)(name, options as never, directory),
  deleteDatabaseAsync: async (name: string) => {
    // As SQLite leaves it once the last connection is closed. Otherwise the new file would get the old changes.
    if (existsSync(join(files.folder, `${name}-wal`))) throw new Error("still open");
    unlinkSync(join(files.folder, name));
  },
}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
vi.mock("@/data-access-layer/api/client", () => ({ apiGet: vi.fn(), apiPost: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  files.folder = mkdtempSync(join(tmpdir(), "cinq-open-"));
});
afterEach(() => rmSync(files.folder, { recursive: true, force: true }));

it("starts again with an empty library, and keeps only the settings", async () => {
  const { openLibrary, reopenLibrary } = await import("@/data-access-layer/library/database/open-library");
  const old = await openLibrary();
  await createWatchlist({ db: old, name: "Weekend" });
  await changeSettings({ db: old, change: { accent: "lime" } });

  const fresh = await reopenLibrary("empty");
  expect(fresh.id).not.toBe(old.id);
  expect(await fresh.rows("lists")).toEqual([]);
  expect(await fresh.rows("settings")).toMatchObject([{ accent: "lime" }]);
  // Work outside React gets the same one.
  expect(await openLibrary()).toBe(fresh);
  await fresh.close();
});

it("doesn't show shared lists to the friends of the account that gets them", async () => {
  const { openLibrary, reopenLibrary } = await import("@/data-access-layer/library/database/open-library");
  const old = await openLibrary();
  const { id } = await createWatchlist({ db: old, name: "Weekend" });
  await shareWatchlist({ db: old, id, visibility: "friends", show_status: true });
  const joined = await reopenLibrary("join");
  expect(await joined.rows("lists")).toMatchObject([{ name: "Weekend", visibility: "private", show_status: false }]);
  await joined.close();
});

it("keeps everything when another account gets the lists", async () => {
  const { openLibrary, reopenLibrary } = await import("@/data-access-layer/library/database/open-library");
  const old = await openLibrary();
  // Still being written when the library closes.
  const writing = createWatchlist({ db: old, name: "Weekend" });
  const joined = await reopenLibrary("join");
  await writing;
  expect(joined.id).toBe(old.id);
  expect(await joined.rows("lists")).toMatchObject([{ name: "Weekend" }]);
  await joined.close();
});
