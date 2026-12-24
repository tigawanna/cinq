import { randomUUID } from "node:crypto";
import type * as phoneTables from "@cinq/db/phone/shared-lists";
import { afterAll, beforeAll, beforeEach, expect, it } from "vite-plus/test";
import {
  markKey,
  memberKey,
  sharedItemKey,
  type InvitePreviewResponse,
  type InviteResponse,
  type SharedList,
  type SharedListItem,
  type SharedListMark,
  type SharedListMember,
} from "../src/contract";
import { request } from "./helpers";
import { createWorld, type Phone, type World } from "./shared-lists-world";

/** The tables on a phone hold exactly the rows that the contract describes. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const rowsMatchContract: [
  Same<typeof phoneTables.lists.$inferSelect, SharedList>,
  Same<typeof phoneTables.members.$inferSelect, SharedListMember>,
  Same<typeof phoneTables.items.$inferSelect, SharedListItem>,
  Same<typeof phoneTables.marks.$inferSelect, SharedListMark>,
] = [true, true, true, true];
rowsMatchContract;

let world: World;
beforeAll(async () => {
  world = await createWorld();
});
afterAll(() => world.close());
beforeEach(() => {
  world.d1.beforeWrite = null;
});

const item = (phone: Phone, listId: string, id: number, title = `Film ${id}`): SharedListItem => ({
  key: sharedItemKey(listId, "movie", id),
  list_id: listId,
  id,
  media_type: "movie",
  title,
  poster_path: "/p_1.jpg",
  backdrop_path: null,
  release_date: "2024-01-01",
  vote_average: 7.5,
  added_at: 1000 + id,
  added_by: phone.uid,
});
const mark = (phone: Phone, listId: string, id: number, rating: number | null): SharedListMark => ({
  key: markKey(listId, "movie", id, phone.uid),
  list_id: listId,
  id,
  media_type: "movie",
  uid: phone.uid,
  watched_at: 5,
  rating,
});
const titles = async (phone: Phone, listId: string) =>
  (await phone.rows<SharedListItem>("items", listId)).map((row) => row.title).sort();
const ratings = async (phone: Phone, listId: string) =>
  Object.fromEntries(
    (await phone.rows<SharedListMark>("marks", listId)).map((row) => [row.uid, row.rating]),
  );
const syncAll = async (...phones: Phone[]) => {
  for (const phone of phones) await phone.sync();
};
const people = (...names: string[]) => {
  const run = randomUUID().slice(0, 8);
  return Promise.all(names.map((name) => world.phone(`${name}-${run}`, name)));
};
const invite = (owner: Phone, listId: string) =>
  owner.call<InviteResponse>(`/v1/lists/${listId}/invites`, "POST");

/** The list and its titles in one write, as sharing a private list does. */
async function startList(owner: Phone, films: number[], others: Phone[] = []) {
  const id = randomUUID();
  await owner.engine.mutate([
    {
      type: "insert",
      collectionId: "lists",
      row: { id, name: "Marathon", owner_uid: owner.uid, created_at: 1 } satisfies SharedList,
    },
    ...films.map((film) => ({
      type: "insert" as const,
      collectionId: "items" as const,
      row: item(owner, id, film),
    })),
  ]);
  await owner.sync();
  for (const other of others) {
    const { code } = await invite(owner, id);
    await other.call(`/v1/invites/${code}/join`, "POST");
  }
  await syncAll(owner, ...others);
  return id;
}

it("shares a list and its titles with whoever has the code", async () => {
  const [dennis, amara] = await people("Dennis", "Amara");
  const listId = await startList(dennis!, [1, 2]);
  expect(await dennis!.engine.deadLetters()).toEqual([]);
  expect(await dennis!.engine.pendingEvents()).toEqual([]);
  const { code } = await invite(dennis!, listId);
  // Typed by hand: lower case, with a space.
  const typed = encodeURIComponent(`${code.slice(0, 4)} ${code.slice(4)}`.toLowerCase());
  const preview = `/v1/invites/${typed}`;
  expect(await amara!.call<InvitePreviewResponse>(preview)).toEqual({
    listId,
    listName: "Marathon",
    ownerName: "Dennis",
    memberCount: 1,
    isMember: false,
  });
  await amara!.call(`${preview}/join`, "POST");
  await amara!.call(`${preview}/join`, "POST"); // tapping twice is harmless
  await syncAll(amara!, dennis!);
  for (const phone of [dennis!, amara!]) {
    expect(await titles(phone, listId)).toEqual(["Film 1", "Film 2"]);
    const members = await phone.rows<SharedListMember>("members", listId);
    expect(members.map(({ name, role }) => `${name} ${role}`).sort()).toEqual([
      "Amara editor",
      "Dennis owner",
    ]);
  }
  expect((await amara!.rows<SharedListItem>("items", listId))[0]?.added_at).toBe(1001);
});

it("gives someone who joins late the whole list, although their phone is far ahead", async () => {
  const [dennis, amara] = await people("Dennis", "Amara");
  const old = await startList(
    dennis!,
    Array.from({ length: 20 }, (_, i) => i + 1),
  );
  await startList(amara!, [100]);
  const { code } = await invite(dennis!, old);
  await amara!.call(`/v1/invites/${code}/join`, "POST");
  await amara!.sync();
  expect(await titles(amara!, old)).toHaveLength(20);
});

it("merges offline edits, and the first to add a title keeps the credit on both phones", async () => {
  const [dennis, amara] = await people("Dennis", "Amara");
  const listId = await startList(dennis!, [1], [amara!]);
  dennis!.network.online = amara!.network.online = false;
  await dennis!.engine.insert("items", [item(dennis!, listId, 2), item(dennis!, listId, 3)]);
  await amara!.engine.insert("items", [item(amara!, listId, 3), item(amara!, listId, 4)]);
  await dennis!.engine.insert("marks", mark(dennis!, listId, 1, 4));
  await amara!.engine.insert("marks", mark(amara!, listId, 1, 5));
  dennis!.network.online = amara!.network.online = true;
  await syncAll(dennis!, amara!, dennis!);
  for (const phone of [dennis!, amara!]) {
    expect(await titles(phone, listId)).toEqual(["Film 1", "Film 2", "Film 3", "Film 4"]);
    expect(await phone.engine.get("items", sharedItemKey(listId, "movie", 3))).toMatchObject({
      added_by: dennis!.uid,
    });
    expect(await ratings(phone, listId)).toEqual({ [dennis!.uid]: 4, [amara!.uid]: 5 });
  }
});

it("takes back what the server refuses, and keeps the edits it allows", async () => {
  const [dennis, amara] = await people("Dennis", "Amara");
  const listId = await startList(dennis!, [1, 2], [amara!]);
  await dennis!.engine.insert("marks", mark(dennis!, listId, 1, 4));
  await syncAll(dennis!, amara!);

  await amara!.engine.update("lists", listId, { name: "Mine now" });
  await amara!.engine.delete("lists", listId);
  await amara!.engine.update("marks", markKey(listId, "movie", 1, dennis!.uid), { rating: 1 });
  await amara!.engine.delete("members", memberKey(listId, dennis!.uid));
  await amara!.engine.insert("marks", mark(amara!, listId, 1, 6));
  await amara!.engine.insert("marks", mark(amara!, listId, 2, 3));
  await amara!.engine.insert("items", {
    ...item(amara!, listId, 9),
    poster_path: "https://evil.example/x.jpg",
  });
  await amara!.engine.insert("items", {
    ...item(amara!, listId, 8),
    added_by: dennis!.uid,
    added_at: 9e15,
  });
  await syncAll(amara!, amara!, dennis!);

  for (const phone of [amara!, dennis!]) {
    expect(await phone.rows<SharedList>("lists", listId)).toMatchObject([{ name: "Marathon" }]);
    expect(await phone.rows("members", listId)).toHaveLength(2);
    expect(await titles(phone, listId)).toEqual(["Film 1", "Film 2", "Film 8"]);
    expect(await ratings(phone, listId)).toEqual({ [dennis!.uid]: 4, [amara!.uid]: 3 });
    const added = await phone.engine.get("items", sharedItemKey(listId, "movie", 8));
    expect(added?.added_by).toBe(amara!.uid);
    expect(added?.added_at).toBeLessThanOrEqual(Date.now());
  }
  expect(await amara!.engine.pendingEvents()).toEqual([]);
  expect((await amara!.engine.deadLetters()).map((letter) => letter.message)).toContain(
    "Ratings go from 1 to 5",
  );
});

it("takes the list away from someone removed, and cancels the code they still have", async () => {
  const [dennis, jonah] = await people("Dennis", "Jonah");
  const listId = await startList(dennis!, [1, 2], [jonah!]);
  const { code } = await invite(dennis!, listId);
  jonah!.network.online = false;
  await dennis!.call(`/v1/lists/${listId}/members/${jonah!.uid}`, "DELETE");
  await jonah!.engine.insert("items", item(jonah!, listId, 9));
  jonah!.network.online = true;
  await syncAll(jonah!, dennis!);

  for (const collection of ["lists", "members", "items", "marks"] as const) {
    expect(await jonah!.rows(collection, listId)).toEqual([]);
  }
  expect(await titles(dennis!, listId)).toEqual(["Film 1", "Film 2"]);
  expect(await dennis!.rows("members", listId)).toHaveLength(1);
  expect((await jonah!.request(`/v1/invites/${code}/join`, "POST")).status).toBe(404);

  const again = await invite(dennis!, listId);
  await jonah!.call(`/v1/invites/${again.code}/join`, "POST");
  await jonah!.sync();
  expect(await titles(jonah!, listId)).toEqual(["Film 1", "Film 2"]);
});

it("lets a member leave but not the owner; what they added stays", async () => {
  const [dennis, amara] = await people("Dennis", "Amara");
  const listId = await startList(dennis!, [1], [amara!]);
  await amara!.engine.insert("items", item(amara!, listId, 2));
  await amara!.sync();
  const membership = (phone: Phone) => `/v1/lists/${listId}/members/${phone.uid}`;
  expect((await amara!.request(membership(dennis!), "DELETE")).status).toBe(403);
  expect((await dennis!.request(membership(dennis!), "DELETE")).status).toBe(400);
  await amara!.call(membership(amara!), "DELETE");
  await syncAll(amara!, dennis!);
  expect(await amara!.rows("lists", listId)).toEqual([]);
  expect(await titles(dennis!, listId)).toEqual(["Film 1", "Film 2"]);
});

it("deletes a list for everyone, and nobody can bring it back with an old edit", async () => {
  const [dennis, amara] = await people("Dennis", "Amara");
  const listId = await startList(dennis!, [1, 2], [amara!]);
  const { code } = await invite(dennis!, listId);
  expect((await amara!.request(`/v1/lists/${listId}`, "DELETE")).status).toBe(403);
  amara!.network.online = false;
  await amara!.engine.insert("marks", mark(amara!, listId, 1, 5));
  await dennis!.call(`/v1/lists/${listId}`, "DELETE");
  amara!.network.online = true;
  await syncAll(amara!, dennis!);
  for (const phone of [dennis!, amara!]) {
    for (const collection of ["lists", "members", "items", "marks"] as const) {
      expect(await phone.rows(collection, listId)).toEqual([]);
    }
  }
  expect((await amara!.request(`/v1/invites/${code}`)).status).toBe(404);
  for (const table of ["rows", "members", "invites"]) {
    const sql = `SELECT count(*) AS n FROM ${table} WHERE list_id = ?`;
    expect(await world.database.prepare(sql).bind(listId).first("n")).toBe(0);
  }
});

it("undoes a write if its author is removed between the check and the write", async () => {
  const [dennis, jonah] = await people("Dennis", "Jonah");
  const listId = await startList(dennis!, [1], [jonah!]);
  await jonah!.engine.insert("items", item(jonah!, listId, 2));
  let removed = false;
  world.d1.beforeWrite = async () => {
    await dennis!.call(`/v1/lists/${listId}/members/${jonah!.uid}`, "DELETE");
    removed = true;
  };
  await syncAll(jonah!, jonah!, dennis!);
  expect(removed).toBe(true);
  expect(await titles(dennis!, listId)).toEqual(["Film 1"]);
  expect(await titles(jonah!, listId)).toEqual([]);
});

it("applies a push once when its answer is lost, also if a part was edited since", async () => {
  const [dennis] = await people("Dennis");
  const id = randomUUID();
  await dennis!.engine.mutate([
    {
      type: "insert",
      collectionId: "lists",
      row: { id, name: "Old", owner_uid: dennis!.uid, created_at: 1 },
    },
    { type: "insert", collectionId: "items", row: item(dennis!, id, 1) },
  ]);
  dennis!.network.loseNextAnswer = true;
  expect((await dennis!.sync()).pushError).toBeDefined();
  // Folded into the insert under a new event id, next to an item that already arrived.
  await dennis!.engine.update("lists", id, { name: "New" });
  await syncAll(dennis!, dennis!);
  expect(await dennis!.engine.pendingEvents()).toEqual([]);
  expect(await dennis!.engine.deadLetters()).toEqual([]);

  const tablet = await world.phone(dennis!.uid, "Dennis");
  await tablet.sync();
  expect(await tablet.rows("lists", id)).toMatchObject([{ name: "New" }]);
  expect(await titles(tablet, id)).toEqual(["Film 1"]);
});

it("keeps strangers out", async () => {
  const [dennis, eve] = await people("Dennis", "Eve");
  const listId = await startList(dennis!, [1]);
  await eve!.engine.insert("items", item(eve!, listId, 2));
  await eve!.engine.insert("lists", {
    id: listId,
    name: "Eve's",
    owner_uid: eve!.uid,
    created_at: 1,
  });
  await syncAll(eve!, dennis!);
  expect(await titles(dennis!, listId)).toEqual(["Film 1"]);
  expect(await dennis!.rows("lists", listId)).toMatchObject([{ name: "Marathon" }]);
  expect(await eve!.rows("items", listId)).toEqual([]);
  expect(await eve!.rows("lists", listId)).toEqual([]);
  expect((await eve!.request(`/v1/lists/${listId}/invites`, "POST")).status).toBe(404);
  expect((await eve!.request(`/v1/lists/${listId}`, "DELETE")).status).toBe(404);
  expect((await eve!.request("/v1/invites/22222222")).status).toBe(404);

  expect((await request("/v1/sync", { env: world.env })).status).toBe(401);
});

it("refuses the 21st person", async () => {
  const [dennis, late] = await people("Dennis", "Late");
  const listId = await startList(dennis!, [1]);
  const { code } = await invite(dennis!, listId);
  const add = "INSERT INTO members VALUES (?, ?, 'editor')";
  await world.database.batch(
    Array.from({ length: 19 }, (_, i) => world.database.prepare(add).bind(listId, `m${i}`)),
  );
  const response = await late!.request(`/v1/invites/${code}/join`, "POST");
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ error: { code: "list_full" } });
});

it("handles long lists and long queues within D1's 50 calls per request", async () => {
  const [dennis, amara] = await people("Dennis", "Amara");
  world.d1.calls = 0;
  const listId = await startList(
    dennis!,
    Array.from({ length: 400 }, (_, i) => i + 1),
  );
  // Asking which server this is, one transaction (2), one page, and a second idle sync.
  expect(world.d1.calls).toBe(5);
  await dennis!.engine.insert(
    "items",
    Array.from({ length: 200 }, (_, i) => item(dennis!, listId, 1000 + i)),
  );
  for (let film = 1; film <= 25; film++) {
    await dennis!.engine.insert("marks", mark(dennis!, listId, film, 5));
  }
  await dennis!.sync();
  const { code } = await invite(dennis!, listId);
  await amara!.call(`/v1/invites/${code}/join`, "POST");
  await amara!.sync(); // two pages
  expect(await titles(amara!, listId)).toHaveLength(600);
  expect(await amara!.rows("marks", listId)).toHaveLength(25);

  const events = Array.from({ length: 17 }, (_, i) => ({
    eventId: `e${i}`,
    txId: `t${i}`,
    collectionId: "marks",
    type: "delete",
    key: markKey(listId, "movie", i, dennis!.uid),
    payload: {},
  }));
  expect((await dennis!.request("/v1/sync", "POST", events)).status).toBe(413);
});

it("leaves the rest of the API working when there is no database", async () => {
  const [dennis] = await people("Dennis");
  const { DB, ...env } = world.env;
  delete world.env.DB;
  const response = await dennis!.request("/v1/sync");
  world.env.DB = DB;
  expect(response.status).toBe(503);
  expect((await request("/v1/health", { env })).status).toBe(200);
});
