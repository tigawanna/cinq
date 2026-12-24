import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { OutboundEvent, PushResponse } from "event-sourced-sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { ApiError } from "@/data-access-layer/api/errors";
import { syncInBackground } from "@/data-access-layer/event-sourced-sqlite/shared-lists/background-task";
import {
  acquireSharedLists,
  type SyncSession,
} from "@/data-access-layer/event-sourced-sqlite/shared-lists/database";
import {
  addSharedTitle,
  createSharedList,
  markSharedTitle,
  readSharedTitles,
  removeSharedTitle,
} from "@/data-access-layer/event-sourced-sqlite/shared-lists/rows";
import type { SyncApi } from "@/data-access-layer/event-sourced-sqlite/shared-lists/transport";

const fake = await vi.hoisted(async () => (await import("./fake-expo-sqlite")).createFakeExpoSqlite());
vi.mock("expo-sqlite", () => fake.sqlite);
vi.mock("@/data-access-layer/api/client", () => ({ apiGet: vi.fn(), apiPost: vi.fn() }));
vi.mock("@/lib/react-native-firebase/auth", () => ({ getCurrentUser: () => null }));
vi.mock("expo-background-task", () => ({}));
vi.mock("expo-task-manager", () => ({}));

const title = (id: number) => ({
  key: `private/movie:${id}`,
  list_id: "private",
  id,
  media_type: "movie" as const,
  title: `Film ${id}`,
  poster_path: null,
  backdrop_path: null,
  release_date: null,
  vote_average: 7.5,
  added_at: 1000 + id,
});

/** Confirms everything. What the real server does with it is tested in `apps/api`. */
function createServer() {
  let seq = 0;
  const pushes: OutboundEvent[][] = [];
  const server = { pushes, pulls: 0, failure: null as Error | null };
  const answer = <T>(value: T) => {
    if (server.failure) throw server.failure;
    return value;
  };
  const api: SyncApi = {
    post: async <T>(_: string, body: unknown) => {
      answer(null);
      const events = body as OutboundEvent[];
      pushes.push(events);
      const confirmed = events.map(({ eventId }) => ({ eventId, globalSeq: ++seq }));
      return { confirmed, backendId: "d1" } satisfies PushResponse as T;
    },
    get: async <T>() => {
      server.pulls += 1;
      return answer({ events: [], cursor: String(seq), hasMore: false, backendId: "d1" }) as T;
    },
  };
  return { ...server, api, server };
}

let world: ReturnType<typeof createServer>;
let session: SyncSession;
beforeEach(() => {
  fake.files.directory = mkdtempSync(join(tmpdir(), "cinq-shared-"));
  world = createServer();
  session = { uid: "dennis", api: world.api };
});
afterEach(() => {
  vi.useRealTimers();
  rmSync(fake.files.directory, { recursive: true });
});

it("shares a long list in transactions the API accepts", async () => {
  const { lists, release } = await acquireSharedLists(session);
  const id = await createSharedList(lists, {
    name: "Marathon",
    titles: Array.from({ length: 900 }, (_, index) => title(index + 1)),
  });
  expect(readSharedTitles(lists, id)).toHaveLength(900);
  await lists.events.sync();
  const events = world.pushes.flat();
  const sizes = new Map<string, number>();
  for (const { txId } of events) sizes.set(txId, (sizes.get(txId) ?? 0) + 1);
  expect([...sizes.values()]).toEqual([401, 400, 100]);
  expect(events[0]).toMatchObject({ collectionId: "lists", key: id, payload: { name: "Marathon" } });
  expect(events[1]).toMatchObject({
    collectionId: "items",
    type: "insert",
    key: `${id}/movie:1`,
    payload: { id: 1, list_id: id, vote_average: 7.5, poster_path: null, added_by: "dennis" },
  });
  await release();
});

it("keeps every edit when offline, signed out or rate limited, however often it tries", async () => {
  const { lists, release } = await acquireSharedLists(session);
  const id = await createSharedList(lists, { name: "Marathon", titles: [title(1)] });
  await lists.events.sync();
  for (const status of [0, 401, 429, 500, 503]) {
    world.server.failure = new ApiError({ status, code: "x", message: `status ${status}` });
    await addSharedTitle(lists, id, title(10 + status));
    for (let attempt = 0; attempt < 10; attempt++) {
      await expect(lists.events.sync()).rejects.toThrow(`status ${status}`);
    }
  }
  expect(await lists.events.deadLetters()).toEqual([]);
  world.server.failure = null;
  await lists.events.sync();
  expect(world.pushes.flat()).toHaveLength(7);
  expect(await lists.events.pendingEvents()).toEqual([]);
  await release();
});

it("sends every mark under one key per person and title, and the removal of a title", async () => {
  const { lists, release } = await acquireSharedLists(session);
  const id = await createSharedList(lists, { name: "Marathon", titles: [title(1), title(2)] });
  await lists.events.sync();
  world.pushes.length = 0;
  await markSharedTitle(lists, { ...title(1), list_id: id }, { watched_at: 5, rating: null });
  await markSharedTitle(lists, { ...title(1), list_id: id }, { watched_at: 5, rating: 4 });
  await removeSharedTitle(lists, `${id}/movie:2`);
  await lists.events.sync();
  expect(world.pushes.flat()).toMatchObject([
    { collectionId: "marks", type: "insert", key: `${id}/movie:1/dennis`, payload: { rating: null, watched_at: 5 } },
    { collectionId: "marks", type: "update", key: `${id}/movie:1/dennis`, payload: { rating: 4, watched_at: 5 } },
    { collectionId: "items", type: "delete", key: `${id}/movie:2` },
  ]);
  await release();
});

it("shares one open file between the app and the background task", async () => {
  const app = await acquireSharedLists(session);
  const task = await acquireSharedLists(session);
  expect(task.lists).toBe(app.lists);
  await task.release();
  await task.release();
  await createSharedList(app.lists, { name: "Still open", titles: [] });
  await app.release();
  expect(() => app.lists.db.all("SELECT 1")).toThrow();

  const other = await acquireSharedLists({ ...session, uid: "amara" });
  expect(await other.lists.events.pendingEvents()).toEqual([]);
  await other.release();
});

it("syncs in the background once an hour, early in the hour", async () => {
  const hour = 60 * 60_000;
  const start = Math.ceil(Date.now() / hour) * hour;
  const pulledAt: number[] = [];
  // The system starts the task every 16 minutes for a day.
  for (let minute = 3; minute < 24 * 60; minute += 16) {
    vi.useFakeTimers({ now: start + minute * 60_000, toFake: ["Date"] });
    if (await syncInBackground(session)) pulledAt.push(minute);
  }
  expect(pulledAt.every((minute) => minute % 60 <= 20)).toBe(true);
  expect(new Set(pulledAt.map((minute) => Math.floor(minute / 60))).size).toBe(pulledAt.length);
  expect(pulledAt.length).toBeGreaterThanOrEqual(22);
});
