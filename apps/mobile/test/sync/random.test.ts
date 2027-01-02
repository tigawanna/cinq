import type { SharedListItem, ReadListResponse } from "@cinq/api/contract";
import { afterAll, beforeAll, expect, it, vi } from "vite-plus/test";
import { setMovieWatched } from "@/data-access-layer/library/progress/watched-rows";
import { createWatchlist, deleteWatchlist, renameWatchlist, toggleInList } from "@/data-access-layer/library/watchlist-rows";
import { createWorld, movie, settle, type SyncedPhone, type World } from "./world";

vi.mock("expo-sqlite", () => ({}));

let world: World;
beforeAll(async () => void (world = await createWorld()), 30_000);
afterAll(() => world.close());

/** Always the same numbers for one seed, so that a failure can be repeated. */
function createRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { chance: (part: number) => next() < part, pick: <T,>(from: readonly T[]) => from[Math.floor(next() * from.length)]! };
}
type Random = ReturnType<typeof createRandom>;

async function doSomething({ db, lists, share }: SyncedPhone, { chance, pick }: Random, step: number) {
  const media = movie(pick([1, 2, 3, 4, 5, 6]));
  const list = pick(await lists());
  if (!list || chance(0.05)) return createWatchlist({ db, name: `List ${step}`, media });
  const { id } = list;
  if (chance(0.45)) return toggleInList({ db, media, listId: id });
  if (chance(0.6)) return setMovieWatched({ db, id: media.id, watched: chance(0.6) });
  if (chance(0.3)) return renameWatchlist({ db, id, name: `Name ${step}` });
  if (chance(0.15)) return deleteWatchlist({ db, id });
  return share(id, chance(0.5) ? { show_status: chance(0.5) } : { visibility: pick(["private", "friends", "friends", "public"]) });
}

/** Someone who follows lists by only ever asking for what is new. */
function createFollower(who: SyncedPhone, owner: SyncedPhone) {
  const following = new Map<string, { cursor: number; items: Map<string, SharedListItem> }>();
  const look = async (id: string) => {
    const known = following.get(id) ?? { cursor: 0, items: new Map<string, SharedListItem>() };
    for (let more = true; more;) {
      const page = await who.call<ReadListResponse>(`/v1/lists/${owner.uid}/${id}?after=${known.cursor}&limit=3`);
      for (const item of page.items) known.items.set(item.key, item);
      for (const key of page.removed) known.items.delete(key);
      known.cursor = page.cursor;
      more = page.hasMore;
    }
    following.set(id, known);
    return [...known.items.values()].sort((a, b) => a.key.localeCompare(b.key));
  };
  return { look };
}

const SEEDS = Array.from({ length: Number(process.env.SEEDS ?? 6) }, (_, index) => index + Number(process.env.FIRST_SEED ?? 1));

it.each(SEEDS)("ends up the same everywhere, whatever happens (%i)", async (seed) => {
  const random = createRandom(seed);
  const { chance, pick } = random;
  const uid = `random-${seed}`;
  const phones = [await world.phone(uid), await world.phone(uid), await world.phone(uid)];
  const friend = await world.phone(`${uid}-friend`);
  await world.befriend(phones[0]!, friend);
  const follower = createFollower(friend, phones[0]!);
  phones.forEach((phone) => void (phone.settings.clockMs = pick([0, 0, -3_600_000, 3_600_000, -40, 40])));

  for (let step = 0; step < 120; step += 1) {
    const phone = pick(phones);
    await doSomething(phone, random, step);
    if (chance(0.1)) phone.settings.online = !phone.settings.online;
    if (chance(0.1)) phone.settings.loseAnswers = 1;
    if (chance(0.3)) {
      const syncing = chance(0.3) ? phones : [pick(phones)];
      await Promise.all(syncing.map((one) => one.sync().catch((error: Error) => expect(error.message).toBe("Network request failed"))));
    }
    if (chance(0.1)) for (const { id } of await phone.lists()) await follower.look(id).catch((error: { status: number }) => expect(error.status).toBe(404));
  }

  for (const phone of phones) Object.assign(phone.settings, { online: true, loseAnswers: 0 });
  await settle(...phones);
  await world.expectSame(uid, ...phones);

  const items = await phones[0]!.items();
  for (const list of await phones[0]!.lists()) {
    if (list.visibility === "private") continue;
    const visible = items
      .filter((item) => item.list_id === list.id)
      .map((item) => (list.show_status ? item : { ...item, status: null, status_at: null }));
    const followed = await follower.look(list.id);
    expect(followed.map(({ seq: _, ...item }) => item)).toEqual(visible);
    // Also what decides which titles are new.
    expect(followed).toEqual(await createFollower(friend, phones[0]!).look(list.id));
  }
}, 30_000);
