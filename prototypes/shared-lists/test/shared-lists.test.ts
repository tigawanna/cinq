import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { followKey, itemKey, markKey, voteKey, type Mark } from "../src/domain.ts";
import type { Device } from "../src/device.ts";
import { useWorld } from "./harness.ts";

const world = useWorld();

const item = (device: Device, listId: string, id: number, title = `Film ${id}`) => ({
  key: itemKey(listId, `movie:${id}`),
  list_id: listId,
  title_key: `movie:${id}`,
  title,
  added_by: device.uid,
  added_at: Date.now(),
});
const mark = (device: Device, listId: string, id: number, fields: Partial<Mark> = {}): Mark => ({
  key: markKey(listId, `movie:${id}`, device.uid),
  list_id: listId,
  title_key: `movie:${id}`,
  uid: device.uid,
  watched_at: Date.now(),
  rating: null,
  emojis: "",
  watched_with: [],
  ...fields,
});
const titles = (device: Device, listId: string) =>
  device.shared.items.toArray
    .filter((row) => row.list_id === listId)
    .map((row) => row.title)
    .sort();
const syncAll = async (...devices: Device[]) => {
  for (const device of devices) await device.sync();
};

/** `owner` starts a list with these films and everyone in `others` joins it. */
async function startList(owner: Device, films: number[], others: [Device, "editor" | "viewer"][]) {
  const listId = randomUUID();
  await owner.shared.lists
    .insert({ id: listId, name: "Sci-fi marathon", owner_uid: owner.uid, created_at: 0 })
    .when("settled");
  await owner.shared.items.insert(films.map((id) => item(owner, listId, id))).when("settled");
  await owner.sync();
  for (const [device, role] of others) {
    const { code } = await owner.call<{ code: string }>(`/lists/${listId}/invites`, "POST", {
      role,
    });
    await device.call(`/invites/${code}/join`, "POST");
  }
  await syncAll(owner, ...others.map(([device]) => device));
  return listId;
}

test("private lists stay on the phone; sharing one moves only that one", async () => {
  const dennis = await world.phone("p1-dennis");
  for (const id of ["watchlist", "secret"]) {
    await dennis.mine.watchlists.insert({ id, name: id }).when("settled");
    await dennis.mine.watchlist_items
      .insert({ key: `${id}/movie:1`, list_id: id, title_key: "movie:1", title: `In ${id}` })
      .when("settled");
  }
  dennis.network.online = false;
  const listId = await dennis.share("watchlist");
  assert.deepEqual(titles(dennis, listId), ["In watchlist"], "works offline");

  dennis.network.online = true;
  await dennis.sync();
  const { results } = await world
    .db()
    .prepare("SELECT payload FROM rows")
    .all<{ payload: string }>();
  const server = results.map((row) => row.payload).join();
  assert.match(server, /In watchlist/);
  assert.doesNotMatch(server, /secret/);
  assert.deepEqual(
    dennis.mine.watchlists.toArray.map((list) => list.id),
    ["secret"],
  );
});

test("someone who joins late gets the whole list, even with a cursor far ahead", async () => {
  const [dennis, amara] = [await world.phone("p2-dennis"), await world.phone("p2-amara")];
  const old = await startList(
    dennis,
    Array.from({ length: 20 }, (_, i) => i + 1),
    [],
  );
  await startList(amara, [100, 101], []); // moves Amara's cursor past everything in `old`

  const { code } = await dennis.call<{ code: string }>(`/lists/${old}/invites`, "POST", {
    role: "editor",
  });
  await amara.call(`/invites/${code}/join`, "POST");
  await syncAll(amara, dennis);
  assert.equal(titles(amara, old).length, 20);
  assert.equal(dennis.shared.members.toArray.filter((row) => row.list_id === old).length, 2);
});

test("offline edits from two people merge, and the first to add a title keeps the credit", async () => {
  const [dennis, amara] = [await world.phone("p3-dennis"), await world.phone("p3-amara")];
  const listId = await startList(dennis, [1], [[amara, "editor"]]);

  dennis.network.online = amara.network.online = false;
  await dennis.shared.items
    .insert([item(dennis, listId, 2), item(dennis, listId, 3)])
    .when("settled");
  await amara.shared.items.insert([item(amara, listId, 3), item(amara, listId, 4)]).when("settled");
  await dennis.shared.marks
    .insert(mark(dennis, listId, 1, { rating: 4, emojis: "🔥🤯" }))
    .when("settled");
  await amara.shared.marks
    .insert(mark(amara, listId, 1, { rating: 5, emojis: "🇰🇪" }))
    .when("settled");
  await amara.sync().catch(() => {});

  dennis.network.online = amara.network.online = true;
  await syncAll(dennis, amara, dennis);
  for (const device of [dennis, amara]) {
    assert.deepEqual(titles(device, listId), ["Film 1", "Film 2", "Film 3", "Film 4"]);
    assert.equal(device.shared.items.get(itemKey(listId, "movie:3"))?.added_by, "p3-dennis");
    const ratings = device.shared.marks.toArray
      .filter((row) => row.list_id === listId)
      .map((row) => row.rating);
    assert.deepEqual(ratings.sort(), [4, 5]);
  }
});

test("an edit the server refuses is undone on the phone", async () => {
  const [dennis, jonah] = [await world.phone("p4-dennis"), await world.phone("p4-jonah")];
  const listId = await startList(dennis, [1, 2], [[jonah, "viewer"]]);

  await jonah.shared.items.insert(item(jonah, listId, 9)).when("settled");
  await jonah.shared.items.delete(itemKey(listId, "movie:1")).when("settled");
  await jonah.shared.lists.update(listId, (list) => void (list.name = "Mine now")).when("settled");
  await jonah.shared.marks.insert(mark(jonah, listId, 1, { emojis: "words" })).when("settled");
  await jonah.shared.marks
    .insert(mark(jonah, listId, 2, { rating: 3, emojis: "👏" }))
    .when("settled");
  assert.deepEqual(titles(jonah, listId), ["Film 2", "Film 9"]);

  await syncAll(jonah, dennis);
  assert.deepEqual(titles(jonah, listId), ["Film 1", "Film 2"]);
  assert.equal(jonah.shared.lists.get(listId)?.name, "Sci-fi marathon");
  for (const device of [dennis, jonah]) {
    const marks = device.shared.marks.toArray.filter((row) => row.list_id === listId);
    assert.deepEqual(
      marks.map((row) => row.rating),
      [3],
      "a viewer's own rating still counts",
    );
  }
});

test("someone removed loses the list, including edits made offline afterwards", async () => {
  const [dennis, jonah] = [await world.phone("p5-dennis"), await world.phone("p5-jonah")];
  const listId = await startList(dennis, [1, 2], [[jonah, "editor"]]);

  jonah.network.online = false;
  await dennis.call(`/lists/${listId}/members/${jonah.uid}`, "DELETE");
  await jonah.shared.items.insert(item(jonah, listId, 9)).when("settled");
  jonah.network.online = true;
  await syncAll(jonah, dennis);

  assert.deepEqual(titles(jonah, listId), []);
  assert.equal(jonah.shared.lists.has(listId), false);
  assert.deepEqual(titles(dennis, listId), ["Film 1", "Film 2"]);
  assert.equal(dennis.shared.members.toArray.filter((row) => row.list_id === listId).length, 1);

  const { code } = await dennis.call<{ code: string }>(`/lists/${listId}/invites`, "POST", {
    role: "viewer",
  });
  await jonah.call(`/invites/${code}/join`, "POST");
  await jonah.sync();
  assert.deepEqual(
    titles(jonah, listId),
    ["Film 1", "Film 2"],
    "and gets it back when invited again",
  );
});

test("losing a role between the check and the write rolls the write back", async () => {
  const [dennis, jonah] = [await world.phone("p6-dennis"), await world.phone("p6-jonah")];
  const listId = await startList(dennis, [1], [[jonah, "editor"]]);
  await jonah.shared.items.insert(item(jonah, listId, 2)).when("settled");
  world.hooks.beforeCommit = async () => {
    world.hooks.beforeCommit = undefined;
    await dennis.call(`/lists/${listId}/members/${jonah.uid}`, "PATCH", { role: "viewer" });
  };
  await syncAll(jonah, jonah, dennis);
  assert.deepEqual(titles(dennis, listId), ["Film 1"]);
  assert.deepEqual(titles(jonah, listId), ["Film 1"]);
});

test("'watched with' asks the other person, who can answer offline", async () => {
  const [dennis, amara] = [await world.phone("p7-dennis"), await world.phone("p7-amara")];
  const listId = await startList(dennis, [1], [[amara, "editor"]]);
  await dennis.shared.marks
    .insert(mark(dennis, listId, 1, { watched_with: [amara.uid, "a-stranger"] }))
    .when("settled");
  await syncAll(dennis, amara);
  assert.equal(dennis.shared.notices.size, 0);
  const [notice] = amara.shared.notices.toArray;
  assert.equal(notice?.from_uid, "p7-dennis");

  amara.network.online = false;
  await amara.shared.notices
    .update(notice!.id, (draft) => void (draft.status = "done"))
    .when("settled");
  await amara.shared.marks.insert(mark(amara, listId, 1, { rating: 5 })).when("settled");
  amara.network.online = true;
  await syncAll(amara, dennis);
  assert.equal(dennis.shared.marks.get(markKey(listId, "movie:1", amara.uid))?.rating, 5);
});

test("community: read online, follow and vote offline, each person counted once", async () => {
  const wanjiku = await world.phone("p8-wanjiku");
  const [phone, tablet] = [
    await world.phone("p8-dennis", "phone"),
    await world.phone("p8-dennis", "tablet"),
  ];
  const { id } = await wanjiku.call<{ id: string }>("/community", "POST", {
    name: "Best Kenyan films",
  });
  const add = (n: number) =>
    wanjiku.call<{ status: string }>(`/community/${id}/items`, "POST", {
      titleKey: `movie:${n}`,
      title: `Film ${n}`,
    });
  for (const n of [1, 2, 3, 4, 5]) assert.equal((await add(n)).status, "added");
  assert.equal((await add(3)).status, "already_there");
  await assert.rejects(add(6), /5 titles a day/);

  const fields = { uid: "p8-dennis", list_id: id };
  const vote = { ...fields, key: voteKey("p8-dennis", id, "movie:3"), title_key: "movie:3" };
  for (const device of [phone, tablet]) {
    device.network.online = false;
    await device.shared.votes.insert(vote).when("settled");
    await device.shared.follows
      .insert({ ...fields, key: followKey("p8-dennis", id), name: "" })
      .when("settled");
    device.network.online = true;
  }
  await syncAll(phone, tablet, phone);

  const top = await phone.call<{ title: string; votes: number }[]>(`/community/${id}/items`);
  assert.deepEqual([top[0]?.title, top[0]?.votes], ["Film 3", 1]);
  const [list] = await phone.call<{ follower_count: number }[]>("/community");
  assert.equal(list?.follower_count, 1);
  assert.equal(phone.shared.follows.toArray[0]?.name, "Best Kenyan films");
  assert.equal(phone.shared.items.size, 0, "its titles are not copied to the phone");

  await tablet.shared.votes.delete(vote.key).when("settled");
  await syncAll(tablet, phone);
  assert.equal(phone.shared.votes.size, 0);
  const after = await phone.call<{ votes: number }[]>(`/community/${id}/items`);
  assert.ok(after.every((row) => row.votes === 0));
});

test("a push whose answer was lost is not applied twice", async () => {
  const [dennis, amara] = [await world.phone("p9-dennis"), await world.phone("p9-amara")];
  const listId = await startList(dennis, [1], [[amara, "editor"]]);
  await dennis.shared.marks
    .insert(mark(dennis, listId, 1, { watched_with: [amara.uid] }))
    .when("settled");
  dennis.network.loseNextPushAnswer = true;
  await dennis.sync().catch(() => {});
  await syncAll(dennis, dennis, amara);
  assert.equal(amara.shared.notices.size, 1);
  assert.equal(amara.shared.marks.size, 1);
  const { pendingCount, deadLetterCount } = dennis.status();
  assert.deepEqual([pendingCount, deadLetterCount], [0, 0], "and the phone knows it arrived");
});

test("renaming a new list after its answer was lost keeps the new name", async () => {
  const dennis = await world.phone("p13-dennis");
  const id = randomUUID();
  await dennis.shared.lists
    .insert({ id, name: "Old", owner_uid: dennis.uid, created_at: 0 })
    .when("settled");
  dennis.network.loseNextPushAnswer = true;
  await dennis.sync().catch(() => {});
  // The library folds this into the unconfirmed insert, under a new event id.
  await dennis.shared.lists.update(id, (list) => void (list.name = "New")).when("settled");
  await syncAll(dennis, dennis);
  const other = await world.phone("p13-dennis", "other");
  await other.sync();
  assert.equal(other.shared.lists.get(id)?.name, "New");
  assert.equal(dennis.status().deadLetterCount, 0);
});

test("a second phone starts from the current state, not the history", async () => {
  const dennis = await world.phone("p10-dennis", "old");
  const listId = await startList(dennis, [1, 2, 3], []);
  await dennis.shared.marks.insert(mark(dennis, listId, 1)).when("settled");
  await dennis.sync();
  for (const rating of [1, 2, 3, 4, 5]) {
    await dennis.shared.marks
      .update(markKey(listId, "movie:1", dennis.uid), (draft) => void (draft.rating = rating))
      .when("settled");
    await dennis.sync();
  }
  const fresh = await world.phone("p10-dennis", "new");
  await fresh.sync();
  assert.deepEqual(titles(fresh, listId), ["Film 1", "Film 2", "Film 3"]);
  assert.equal(fresh.shared.marks.toArray[0]?.rating, 5);
  const feed = await world
    .db()
    .prepare("SELECT count(*) AS n FROM feed WHERE uid = 'p10-dennis'")
    .first<{ n: number }>();
  assert.equal(feed?.n, 6, "1 list + 1 member + 3 titles + 1 mark");
});

test("strangers can't write to a list or read it", async () => {
  const [dennis, eve] = [await world.phone("p11-dennis"), await world.phone("p11-eve")];
  const listId = await startList(dennis, [1], []);
  await eve.shared.items.insert(item(eve, listId, 2)).when("settled");
  await eve.shared.marks.insert({ ...mark(dennis, listId, 1), rating: 1 }).when("settled");
  await syncAll(eve, dennis);
  assert.deepEqual(titles(dennis, listId), ["Film 1"]);
  assert.equal(dennis.shared.marks.size, 0);
  assert.equal(eve.shared.items.size + eve.shared.marks.size, 0);
  await assert.rejects(
    eve.call(`/lists/${listId}/invites`, "POST", { role: "editor" }),
    /Only the owner/,
  );
});

test("sharing 200 titles at once takes no more D1 calls than sharing one", async () => {
  const dennis = await world.phone("p12-dennis");
  world.meter.calls = 0;
  const listId = await startList(
    dennis,
    Array.from({ length: 200 }, (_, i) => i + 1),
    [],
  );
  assert.equal(
    (await world.db().prepare("SELECT 1 FROM rows WHERE list_id = ?").bind(listId).all()).results
      .length,
    202,
  );
  // 2 transactions x 2 calls; the rest is one call per page pulled (7 rows a page in tests).
  assert.ok(world.meter.calls <= 4 + Math.ceil(202 / 7) * 2 + 2, `${world.meter.calls} calls`);
});

test("cost: D1 rows used by one shared action", async (t) => {
  for (const size of [2, 5, 10, 25]) {
    const owner = await world.phone(`cost${size}-owner`);
    const listId = await startList(owner, [1], []);
    for (let n = 1; n < size; n++) {
      await world
        .db()
        .prepare("INSERT INTO members VALUES (?, ?, 'editor')")
        .bind(listId, `cost${size}-${n}`)
        .run();
    }
    await owner.sync();
    Object.assign(world.meter, { read: 0, written: 0, calls: 0 });
    await owner.shared.marks.insert(mark(owner, listId, 1, { rating: 5 })).when("settled");
    await owner.sync();
    const first = { ...world.meter };
    Object.assign(world.meter, { read: 0, written: 0, calls: 0 });
    await owner.sync();
    t.diagnostic(
      `${size} members: ${first.written} rows written, ${first.read} read, ${first.calls} D1 calls; idle sync: ${world.meter.written} written, ${world.meter.read} read`,
    );
  }
});
