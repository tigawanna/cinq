import { createCollection } from "@tanstack/db";
import {
  createNodeSQLitePersistence,
  persistedCollectionOptions,
} from "@tanstack/node-db-sqlite-persistence";
import Database from "better-sqlite3";
import {
  defineCollections,
  generateEventId,
  type PullResponse,
  type PushResponse,
} from "event-sourced-collection";
import { createNodeEventSourcedDB } from "event-sourced-collection/node";
import { join } from "node:path";
import {
  itemKey,
  type Follow,
  type Mark,
  type Member,
  type Notice,
  type SharedItem,
  type SharedList,
  type Vote,
} from "./domain.ts";

/** Stand-ins for the app's existing `Watchlist` and `WatchlistItem`. */
export interface PrivateList {
  id: string;
  name: string;
}
export interface PrivateItem {
  key: string;
  list_id: string;
  title_key: string;
  title: string;
}

const modules = (file: string) => ({
  database: new Database(file),
  createNodeSQLitePersistence,
  createCollection,
  persistedCollectionOptions,
});

/** The app's database as it is today: no account, no `sync`, never leaves the phone. */
const privateCollections = defineCollections({
  watchlists: { getKey: (row: PrivateList) => row.id },
  watchlist_items: { getKey: (row: PrivateItem) => row.key },
});

/** A second file per account, holding only what is shared. */
const sharedCollections = defineCollections({
  lists: { getKey: (row: SharedList) => row.id },
  members: { getKey: (row: Member) => row.key },
  items: { getKey: (row: SharedItem) => row.key },
  marks: { getKey: (row: Mark) => row.key },
  notices: { getKey: (row: Notice) => row.id },
  votes: { getKey: (row: Vote) => row.key },
  follows: { getKey: (row: Follow) => row.key },
});

export type Send = (path: string, init?: RequestInit) => Promise<Response>;

/** One phone. `send` is its network; `online` is its airplane mode switch. */
export async function openDevice({
  dir,
  name,
  uid,
  send,
}: {
  dir: string;
  name: string;
  uid: string;
  send: Send;
}) {
  const network = { online: true, loseNextPushAnswer: false };

  const request: Send = async (path, init) => {
    if (!network.online) throw new TypeError("Network request failed");
    const response = await send(path, {
      ...init,
      headers: { "x-test-uid": uid, "content-type": "application/json" },
    });
    if (!response.ok)
      throw Object.assign(new Error(await response.text()), { status: response.status });
    return response;
  };

  const privateHandle = createNodeEventSourcedDB({
    collections: privateCollections,
    modules: modules(join(dir, `${name}.sqlite`)),
  });
  const sharedHandle = createNodeEventSourcedDB({
    collections: sharedCollections,
    modules: modules(join(dir, `${name}-shared-${uid}.sqlite`)),
    // Workers Free allows 50 D1 calls per request; a transaction takes at most 3.
    pushBatchSize: 10,
    retry: { baseDelayMs: 0, maxDelayMs: 0 },
    sync: {
      push: async (events) => {
        const response = await request("/sync", { method: "POST", body: JSON.stringify(events) });
        if (network.loseNextPushAnswer) {
          network.loseNextPushAnswer = false;
          throw new TypeError("Network request failed");
        }
        return (await response.json()) as PushResponse;
      },
      pull: async (since) =>
        (await request(`/sync?since=${since}`)).json() as Promise<PullResponse>,
    },
  });
  await privateHandle.ensureDb();
  await sharedHandle.ensureDb();
  const mine = privateHandle.db.collections;
  const shared = sharedHandle.db.collections;

  return {
    uid,
    network,
    mine,
    shared,
    sync: () => sharedHandle.db.sync(),
    status: () => sharedHandle.db.getSyncStatus(),
    /** Calls the online-only API. */
    call: async <T>(path: string, method = "GET", body?: object): Promise<T> => {
      const response = await request(path, { method, body: body && JSON.stringify(body) });
      return (response.status === 204 ? undefined : await response.json()) as T;
    },
    /**
     * Moves a private list into the shared database. It gets a new id, because
     * the default list has the same id ("watchlist") on every phone.
     */
    share: async (listId: string): Promise<string> => {
      const list = mine.watchlists.get(listId)!;
      const items = mine.watchlist_items.toArray.filter((item) => item.list_id === listId);
      const id = generateEventId();
      const now = Date.now();
      await shared.lists
        .insert({ id, name: list.name, owner_uid: uid, created_at: now })
        .when("settled");
      if (items.length > 0) {
        await shared.items
          .insert(
            items.map(({ title_key, title }) => ({
              key: itemKey(id, title_key),
              list_id: id,
              title_key,
              title,
              added_by: uid,
              added_at: now,
            })),
          )
          .when("settled");
        await mine.watchlist_items.delete(items.map((item) => item.key)).when("settled");
      }
      await mine.watchlists.delete(listId).when("settled");
      return id;
    },
    close: async () => {
      await privateHandle.close();
      await sharedHandle.close();
    },
  };
}

export type Device = Awaited<ReturnType<typeof openDevice>>;
