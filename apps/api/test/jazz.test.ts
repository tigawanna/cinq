import { app } from "@cinq/db/jazz";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { memory, type Jazz } from "jazz-tools/backend";
import { createJazzClient } from "jazz-tools/client";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vite-plus/test";
import { createCinqJazz } from "../src/jazz";
import { setFirebaseKeySource } from "../src/middleware/auth";
import { accountRoutes } from "../src/routes/account";
import { makeSigner, PROJECT_ID, signToken, type Signer } from "./helpers";

/** The server's Jazz with real clients. Only the store differs: a Durable Object needs Cloudflare. */
let signer: Signer;
let jazz: Jazz;
let server: Server;
let url: string;
const open: { close(): Promise<void> }[] = [];

beforeAll(async () => {
  signer = await makeSigner();
  setFirebaseKeySource(signer.publicKey);
  jazz = createCinqJazz({ store: memory(), firebaseProjectId: PROJECT_ID });
  server = createServer((request, response) => jazz.nodeHandler(request, response));
  await jazz.attach(server);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/jazz`;
});
afterEach(async () => {
  for (const session of open.splice(0)) await session.close();
});
afterAll(async () => {
  await jazz.close();
  server.close();
  setFirebaseKeySource(null);
});

async function phone(token: string | null) {
  const session = await createJazzClient({
    serverUrl: url,
    bearer: () => token,
    client: () => import("jazz-tools/local-first"),
    driver: { type: "memory" },
  });
  open.push(session);
  await session.refresh();
  return session;
}
const list = { key: "watchlist", created_at: new Date(0) };
const saved = { tier: "global" } as const;

it("gives a person the same account on every phone, and nobody else their lists", async () => {
  const [one, two] = [
    await phone(await signToken(signer, { sub: "ann" })),
    await phone(await signToken(signer, { sub: "ann" })),
  ];
  const other = await phone(await signToken(signer, { sub: "bob" }));
  expect(one.getSnapshot().user?.accountId).toBe(two.getSnapshot().user?.accountId);
  await one.db.insert(app.watchlists, list).wait(saved);
  await vi.waitFor(async () => expect(await two.db.all(app.watchlists)).toHaveLength(1), 5000);
  expect(await other.db.all(app.watchlists, { tier: "remote" })).toEqual([]);
});

it("knows nobody without a token, or with a bad one", async () => {
  expect((await phone(null)).getSnapshot().user).toBeNull();
  expect(
    (await phone(await signToken(signer, { aud: "another-app" }))).getSnapshot().user,
  ).toBeNull();
  expect(
    (await phone(await signToken(signer, { expSecondsFromNow: -3600 }))).getSnapshot().user,
  ).toBeNull();
});

it("deletes everything of one person, and nothing of others", async () => {
  const [token, otherToken] = [
    await signToken(signer, { sub: "eve" }),
    await signToken(signer, { sub: "dan" }),
  ];
  const [eve, dan] = [await phone(token), await phone(otherToken)];
  const now = new Date();
  for (const { db } of [eve, dan]) {
    const { id: list_id } = await db.insert(app.watchlists, list).wait(saved);
    await db
      .insert(app.watchlist_items, {
        list_id,
        tmdb_id: 1,
        media_type: "tv",
        title: "Show",
        added_at: now,
      })
      .wait(saved);
    await db
      .insert(app.watched_episodes, { show_id: 1, season: 1, episode: 1, watched_at: now })
      .wait(saved);
    await db
      .insert(app.watched_seasons, {
        show_id: 1,
        season: 1,
        episodes: [1],
        watched_at: [now],
        trakt_sent: [],
        trakt_seen: [],
        trakt_removed: [],
      })
      .wait(saved);
    await db.insert(app.settings, { accent: "teal", changed_at: now }).wait(saved);
  }
  const remove = (headers: Record<string, string>) =>
    accountRoutes(jazz).request("/v1/account", { method: "DELETE", headers });
  expect((await remove({})).status).toBe(401);
  expect((await remove({ Authorization: `Bearer ${token}` })).status).toBe(200);

  const tables = [
    app.watchlists,
    app.watchlist_items,
    app.watched_episodes,
    app.watched_seasons,
    app.settings,
  ];
  const count = async (who: typeof eve) =>
    Promise.all(
      tables.map(
        async (table) =>
          (await who.db.all(table as typeof app.settings, { tier: "remote" })).length,
      ),
    );
  expect(await count(await phone(token))).toEqual([0, 0, 0, 0, 0]);
  expect(await count(dan)).toEqual([1, 1, 1, 1, 1]);
});
