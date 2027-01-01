import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { readLibrary } from "@/data-access-layer/library/library";
import { setEpisodeWatched, setMovieWatched, setSeasonWatched } from "@/data-access-layer/library/progress/watched-rows";
import { syncWithTrakt } from "@/data-access-layer/library/trakt/sync";
import { deleteWatchlist, mergeLibrary } from "@/data-access-layer/library/watchlist-rows";
import { setTraktConnected, setTraktInSync, useTrakt } from "@/store/trakt-store";
import { openPhone, type Phone } from "./fake-sqlite";

const TOKENS = JSON.stringify({ access: "a", refresh: "r", expiresAt: Date.now() + 86_400_000 });
vi.mock("expo-secure-store", () => ({
  getItemAsync: async () => TOKENS,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}));
vi.mock("expo-file-system", () => ({ File: class {} }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));

interface Sent {
  movies: { ids: { tmdb: number }; watched_at?: string }[];
  shows: { ids: { tmdb: number }; seasons: { number: number; episodes: { number: number; watched_at?: string }[] }[] }[];
}

/** Trakt with a history of its own. Like the real one it keeps every play, also of the same episode. */
class FakeTrakt {
  plays: { key: string; at: string }[] = [];
  changes = 0;
  calls: string[] = [];
  /** Episodes Trakt doesn't have. */
  unknown = new Set<string>();
  /** Loses the connection at this path, after Trakt did the work. */
  dropAt: string | null = null;
  /** Claims to have more than it gives. */
  extra = 0;

  watch(...keys: string[]) {
    for (const key of keys) this.plays.push({ key, at: "2026-01-01T00:00:00.000Z" });
    this.changes += 1;
  }
  unwatch(...keys: string[]) {
    this.plays = this.plays.filter((play) => !keys.includes(play.key));
    this.changes += 1;
  }
  get keys() {
    return this.plays.map((play) => play.key).sort();
  }

  private write(path: string, { movies, shows }: Sent) {
    const items = [
      ...movies.map((row) => ({ key: `m${row.ids.tmdb}`, at: row.watched_at ?? "" })),
      ...shows.flatMap((show) =>
        show.seasons.flatMap((season) =>
          season.episodes.map((row) => ({ key: `${show.ids.tmdb}/${season.number}/${row.number}`, at: row.watched_at ?? "" })),
        ),
      ),
    ];
    if (path.endsWith("/remove")) this.unwatch(...items.map((item) => item.key));
    else {
      this.plays.push(...items.filter((item) => !this.unknown.has(item.key)));
      this.changes += 1;
    }
  }

  private row({ key, at }: { key: string; at: string }) {
    const watched_at = at === "unknown" ? "1970-01-01T00:00:00.000Z" : at;
    if (key.startsWith("m")) return { watched_at, movie: { title: key, ids: { tmdb: Number(key.slice(1)) } } };
    const [show, season, number] = key.split("/").map(Number);
    return { watched_at, episode: { season, number }, show: { title: `Show ${show}`, ids: { tmdb: show } } };
  }

  fetch = async (address: string, init: RequestInit) => {
    init.signal?.throwIfAborted();
    const url = new URL(address);
    const path = url.pathname;
    this.calls.push(`${init.method} ${path}`);
    const [page, limit] = [Number(url.searchParams.get("page")), Number(url.searchParams.get("limit"))];
    let body: unknown = [];
    const headers: Record<string, string> = {};
    if (init.method === "POST") {
      this.write(path, JSON.parse(init.body as string));
      body = {};
    } else if (path === "/sync/last_activities") body = { all: `change ${this.changes}` };
    else if (path === "/sync/history") {
      body = this.plays.slice((page - 1) * limit, page * limit).map((play) => this.row(play));
      headers["X-Pagination-Page-Count"] = String(Math.ceil(this.plays.length / limit));
      headers["X-Pagination-Item-Count"] = String(this.plays.length + this.extra);
    }
    if (this.dropAt === path) {
      this.dropAt = null;
      throw new TypeError("Network request failed");
    }
    return new Response(JSON.stringify(body), { headers });
  };
}

let phone: Phone;
let trakt: FakeTrakt;
beforeEach(async () => {
  phone = await openPhone();
  trakt = new FakeTrakt();
  vi.stubGlobal("fetch", trakt.fetch);
  setTraktConnected("ann");
  setTraktInSync(true);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await phone.close();
});

const sync = () => syncWithTrakt(phone.db, new AbortController().signal);
const episode = (number: number, watched = true, showId = 5) =>
  setEpisodeWatched({ db: phone.db, showId, season: 1, episode: number, watched });
const cinq = async () => {
  const { watchedEpisodes, watchedMovies } = await readLibrary(phone.db);
  const episodes = [...watchedEpisodes.values()].flatMap((show) => [...show.values()]);
  return [...episodes.map((row) => `${row.show_id}/${row.season}/${row.episode}`), ...[...watchedMovies.keys()].map((id) => `m${id}`)].sort();
};
const both = async () => {
  expect(useTrakt.getState().error).toBeNull();
  expect(await cinq()).toEqual(trakt.keys);
  return trakt.keys;
};
const posts = () => trakt.calls.filter((call) => call.startsWith("POST"));

it("adds both together the first time, and removes nothing", async () => {
  await episode(1);
  await episode(2);
  await setMovieWatched({ db: phone.db, id: 9, watched: true });
  trakt.watch("5/1/2", "7/1/1", "m3");
  await sync();
  // Episode 2 was in both, and still has one play.
  expect(await both()).toEqual(["5/1/1", "5/1/2", "7/1/1", "m3", "m9"]);
  // A show that was only watched on Trakt has to be in a list to be followed.
  expect((await readLibrary(phone.db)).items.map((item) => item.id)).toEqual([7]);
});

it("takes later changes along, both ways", async () => {
  trakt.watch("5/1/1", "5/1/2", "m3");
  await sync();
  await episode(3);
  await episode(1, false);
  await sync();
  expect(await both()).toEqual(["5/1/2", "5/1/3", "m3"]);
  trakt.watch("5/1/4");
  trakt.unwatch("m3");
  await sync();
  expect(await both()).toEqual(["5/1/2", "5/1/3", "5/1/4"]);
  await setSeasonWatched({ db: phone.db, showId: 5, season: 1, today: "2026-12-25", watched: false });
  await sync();
  expect(await both()).toEqual([]);
  expect(await phone.db.rows("watched_episodes")).toEqual([]);
});

it("asks one short question when nothing changed, and sends a new episode without reading everything", async () => {
  trakt.watch("5/1/1");
  await sync();
  trakt.calls = [];
  await sync();
  expect(trakt.calls).toEqual(["GET /sync/last_activities"]);
  await episode(2);
  trakt.calls = [];
  await sync();
  expect(trakt.calls).toEqual(["GET /sync/last_activities", "POST /sync/history", "GET /sync/last_activities"]);
  await sync();
  expect(posts()).toHaveLength(1);
});

it("doesn't send an episode again that another app sent first", async () => {
  await sync();
  await episode(1);
  trakt.watch("5/1/1");
  await sync();
  expect(await both()).toEqual(["5/1/1"]);
});

it("doesn't count something twice when the answer gets lost", async () => {
  await sync();
  await episode(1);
  trakt.dropAt = "/sync/history";
  await sync();
  expect(useTrakt.getState().error).toContain("Couldn't reach Trakt");
  await sync();
  expect(await both()).toEqual(["5/1/1"]);
  expect(posts()).toHaveLength(1);
});

it("handles an episode that was unmarked and marked again", async () => {
  trakt.watch("5/1/1", "5/1/1");
  await sync();
  await episode(1, false);
  expect(await cinq()).toEqual([]);
  await episode(1);
  trakt.calls = [];
  await sync();
  // Trakt still has it, and sending it again would count as watching it a third time.
  expect(posts()).toEqual([]);
  expect(await cinq()).toEqual(["5/1/1"]);
  expect(trakt.keys).toEqual(["5/1/1", "5/1/1"]);
});

it("sends an episode again that was marked again while it was being removed", async () => {
  trakt.watch("5/1/1");
  await sync();
  await episode(1, false);
  const send = trakt.fetch;
  vi.stubGlobal("fetch", async (address: string, init: RequestInit) => {
    const answer = await send(address, init);
    if (init.method === "POST") {
      vi.stubGlobal("fetch", send);
      await episode(1);
    }
    return answer;
  });
  await sync();
  expect(trakt.keys).toEqual([]);
  await sync();
  expect(await both()).toEqual(["5/1/1"]);
});

it("removes an episode on Trakt that was unmarked while it was being sent", async () => {
  await sync();
  await episode(1);
  await episode(2);
  const send = trakt.fetch;
  vi.stubGlobal("fetch", async (address: string, init: RequestInit) => {
    if (init.method === "POST") {
      vi.stubGlobal("fetch", send);
      await episode(1, false);
      await episode(3);
    }
    return send(address, init);
  });
  await sync();
  expect(await cinq()).toEqual(["5/1/2", "5/1/3"]);
  await sync();
  expect(await both()).toEqual(["5/1/2", "5/1/3"]);
});

it("keeps an episode that Trakt doesn't have, and sends it once", async () => {
  await sync();
  trakt.unknown.add("5/1/1");
  await episode(1);
  await sync();
  trakt.watch("m1");
  await sync();
  await sync();
  expect(await cinq()).toEqual(["5/1/1", "m1"]);
  expect(posts()).toHaveLength(1);
});

it("doesn't bring back a show that was taken out of the lists", async () => {
  trakt.watch("7/1/1");
  await sync();
  await deleteWatchlist({ db: phone.db, id: "trakt-watching" });
  trakt.watch("m1");
  await sync();
  expect((await readLibrary(phone.db)).items).toEqual([]);
  trakt.watch("7/1/2");
  await sync();
  expect((await readLibrary(phone.db)).items.map((item) => item.id)).toEqual([7]);
});

it("keeps everything here and stops when the history on Trakt is suddenly gone", async () => {
  const keys = Array.from({ length: 30 }, (_, i) => `5/1/${i + 1}`);
  trakt.watch(...keys);
  await sync();
  trakt.unwatch(...keys);
  await sync();
  expect(await cinq()).toHaveLength(30);
  expect(useTrakt.getState()).toMatchObject({ isInSync: false, error: expect.stringContaining("30 things you watched are gone") });
  setTraktInSync(true);
  await sync();
  expect(await both()).toHaveLength(30);
});

it("removes nothing when Trakt didn't give everything", async () => {
  trakt.watch("5/1/1", "5/1/2");
  await sync();
  trakt.unwatch("5/1/1");
  trakt.extra = 1;
  await sync();
  expect(await cinq()).toEqual(["5/1/1", "5/1/2"]);
});

it("adds both together again after it was off", async () => {
  trakt.watch("5/1/1", "5/1/2");
  await sync();
  setTraktInSync(false);
  await sync();
  await episode(1, false);
  await episode(3);
  trakt.unwatch("5/1/2");
  setTraktInSync(true);
  await sync();
  expect(await both()).toEqual(["5/1/1", "5/1/2", "5/1/3"]);
});

it("sends the time, and says so when it isn't known", async () => {
  const watched_movies = [{ id: 1, watched_at: 0 }, { id: 2, watched_at: Date.parse("2025-05-01") }];
  await mergeLibrary({ db: phone.db, incoming: { lists: [], items: [], watched_episodes: [], watched_movies, muted_titles: [] } });
  await sync();
  expect(trakt.plays).toEqual([{ key: "m1", at: "unknown" }, { key: "m2", at: "2025-05-01T00:00:00.000Z" }]);
});

it("stops when it is turned off, without remembering a sync", async () => {
  const ending = new AbortController();
  await episode(1);
  const running = syncWithTrakt(phone.db, ending.signal);
  setTraktInSync(false);
  ending.abort();
  await running;
  expect(useTrakt.getState()).toMatchObject({ isInSync: false, isSyncing: false, combinedWith: null, error: null });
});

it("keeps two phones the same, each with its own connection", async () => {
  const other = await openPhone();
  // The store is per phone, so switching phones switches it too.
  const saved = new Map<Phone, ReturnType<typeof useTrakt.getState>>();
  let current = phone;
  const syncOn = async (next: Phone) => {
    saved.set(current, useTrakt.getState());
    const state = saved.get(next);
    if (state) useTrakt.setState(state);
    else setTraktInSync(true);
    current = next;
    await syncWithTrakt(next.db, new AbortController().signal);
    expect(useTrakt.getState().error).toBeNull();
  };
  const watchedOn = async ({ db }: Phone) =>
    [...((await readLibrary(db)).watchedEpisodes.get(5)?.values() ?? [])].map((row) => row.episode).sort();
  try {
    trakt.watch("5/1/1", "5/1/2");
    await syncOn(phone);
    await syncOn(other);
    await episode(3);
    await episode(1, false);
    await setEpisodeWatched({ db: other.db, showId: 5, season: 1, episode: 3, watched: true });
    await syncOn(phone);
    await syncOn(other);
    await syncOn(phone);
    expect(await watchedOn(phone)).toEqual([2, 3]);
    expect(await watchedOn(other)).toEqual([2, 3]);
    // Marked on both phones, counted once.
    expect(trakt.keys).toEqual(["5/1/2", "5/1/3"]);
  } finally {
    await other.close();
  }
});
