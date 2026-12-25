import { app } from "@cinq/db/jazz";
import permissions from "@cinq/db/jazz/permissions" with { type: "json" };
import { startTestJazz, type TestJazz } from "jazz-tools/testing";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vite-plus/test";
import { clearPhone, moveIntoAccount } from "@/data-access-layer/library/account/move";
import type { LibraryDb } from "@/data-access-layer/library/jazz";
import { readLibrary, toLibraryData } from "@/data-access-layer/library/library";
import { DEFAULT_LIST_ID } from "@/data-access-layer/library/lists";
import { setEpisodeWatched } from "@/data-access-layer/library/progress/watched-rows";
import { changeSettings, DEFAULT_SETTINGS, readSettings } from "@/data-access-layer/library/settings/settings-rows";
import { createWatchlist, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { openPhone, type Phone } from "./fake-jazz";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));

// Several phones and a server, next to the other tests.
vi.setConfig({ testTimeout: 30_000 });

let server: TestJazz;
const open: Phone[] = [];
beforeAll(async () => {
  server = await startTestJazz({ app, permissions });
});
afterAll(() => server.stop());
afterEach(async () => {
  for (const phone of open.splice(0)) await phone.close();
});

async function phone(user?: string) {
  const opened = await openPhone(user ? { url: server.url, token: server.bearer(user) } : undefined);
  open.push(opened);
  return opened.db;
}
const media = (id: number) =>
  ({ id, media_type: "tv", name: `Show ${id}`, poster_path: null, backdrop_path: null }) as const;
const save = (db: LibraryDb, id: number) => toggleInList({ db, media: media(id), listId: DEFAULT_LIST_ID });
const saved = async (db: LibraryDb) => (await readLibrary(db)).items.map((item) => item.id).sort();

it("brings everything on the phone into a new account, and to the next phone", async () => {
  const guest = await phone();
  await save(guest, 1);
  await createWatchlist({ db: guest, name: "Weekend", media: media(2) });
  await setEpisodeWatched({ db: guest, showId: 1, season: 1, episode: 1, watched: true });
  await changeSettings({ db: guest, change: { accent: "teal" } });
  const before = toLibraryData(await readLibrary(guest));

  await moveIntoAccount(guest, await phone("ann"));
  const next = await phone("ann");
  await vi.waitFor(async () => {
    const after = toLibraryData(await readLibrary(next));
    expect(after.watched_episodes).toEqual(before.watched_episodes);
    expect(new Set(after.lists)).toEqual(new Set(before.lists));
    expect(new Set(after.items)).toEqual(new Set(before.items));
  }, 8000);
  expect(await readSettings(next.db)).toMatchObject({ accent: "teal" });
});

it("adds to an account that has lists already, twice without doubles, and keeps its settings", async () => {
  const first = await phone("bob");
  await save(first, 1);
  await save(first, 2);
  await changeSettings({ db: first, change: { accent: "blue" } });
  await first.db.waitForSync({ timeoutMs: 8000 });

  const guest = await phone();
  await save(guest, 2);
  await save(guest, 3);
  await changeSettings({ db: guest, change: { accent: "lime" } });
  const account = await phone("bob");
  await moveIntoAccount(guest, account);
  await moveIntoAccount(guest, account);
  expect(await saved(account)).toEqual([1, 2, 3]);
  expect(await account.db.all(app.watchlists)).toHaveLength(1);
  expect(await account.db.all(app.watchlist_items)).toHaveLength(3);
  expect(await readSettings(account.db)).toMatchObject({ accent: "blue" });
});

it("leaves an empty phone behind", async () => {
  const guest = await phone();
  await save(guest, 1);
  await changeSettings({ db: guest, change: { accent: "lime" } });
  await clearPhone(guest);
  expect(await saved(guest)).toEqual([]);
  expect(await readSettings(guest.db)).toEqual(DEFAULT_SETTINGS);
});
