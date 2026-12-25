import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { readLibrary } from "@/data-access-layer/library/library";
import { DEFAULT_LIST_ID } from "@/data-access-layer/library/lists";
import type { TraktCode } from "@/data-access-layer/library/trakt/api";
import { connect, disconnect } from "@/data-access-layer/library/trakt/connection";
import { isEmptyPlan, readTraktAccount } from "@/data-access-layer/library/trakt/import";
import { WATCHING_LIST_ID } from "@/data-access-layer/library/trakt/read-export";
import { mergeLibrary } from "@/data-access-layer/library/watchlist-rows";
import { useTrakt } from "@/store/trakt-store";
import { openPhone, type Phone } from "./fake-jazz";

vi.mock("expo-file-system", () => ({ File: class {} }));
const keystore = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => keystore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void keystore.set(key, value),
  deleteItemAsync: async (key: string) => void keystore.delete(key),
}));
vi.mock("jazz-tools/expo", () => ({}));
vi.mock("@/data-access-layer/auth/auth-api", () => ({}));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined },
}));

const OLD = "2019-01-01T00:00:00.000Z";
const title = (tmdb: number, rest: object = {}) => ({ title: `Title ${tmdb}`, ids: { trakt: tmdb, tmdb }, ...rest });
const episode = (show: number, number: number) => ({
  watched_at: OLD,
  type: "episode",
  episode: { season: 1, number },
  show: title(show),
});

const ACCOUNT: Record<string, unknown[]> = {
  "/sync/watchlist": [{ listed_at: OLD, type: "movie", movie: title(1) }],
  "/sync/favorites": [],
  "/users/me/lists": [{ name: "Weekend", created_at: OLD, ids: { trakt: 77 } }],
  "/users/me/lists/77/items/movie,show,season,episode": [{ listed_at: OLD, type: "show", show: title(2) }],
  "/users/hidden/progress_watched": [],
  "/users/hidden/dropped": [{ hidden_at: OLD, type: "show", show: title(13) }],
  "/sync/watched/shows": [
    { show: title(10, { aired_episodes: 1, status: "ended" }) },
    { show: title(11, { aired_episodes: 1, status: "returning series" }) },
    { show: title(12, { aired_episodes: 400, status: "ended" }) },
    { show: title(13, { aired_episodes: 9, status: "returning series" }) },
  ],
  "/sync/history": [
    episode(10, 1),
    episode(11, 1),
    ...Array.from({ length: 300 }, (_, i) => episode(12, i + 1)),
    episode(13, 1),
  ],
};

const tokens = (access_token: string) => ({ access_token, refresh_token: `${access_token}-refresh`, expires_in: 7 * 86_400 });

type Answer = [status: number, body?: unknown, headers?: Record<string, string>] | null;

/** Trakt, as its documentation describes it. `answer` can step in before it. */
function fakeTrakt(answer: (path: string, call: number) => Answer | undefined = () => undefined) {
  const calls: { path: string; headers: Record<string, string>; body: Record<string, string> | null }[] = [];
  let polls = 0;
  const reply = (url: URL): Answer => {
    const path = url.pathname;
    if (path === "/oauth/device/code") {
      const code = { device_code: "dev", user_code: "AB12CD34", verification_url: "https://auth.trakt.tv/activate" };
      return [200, { ...code, expires_in: 600, interval: 0 }];
    }
    if (path === "/oauth/device/token") return (polls += 1) < 3 ? [400] : [200, tokens("secret-token")];
    if (path === "/oauth/token") return [200, tokens("fresh-token")];
    if (path === "/oauth/revoke") return [200];
    if (path === "/users/settings") return [200, { user: { username: "ann" } }];
    const rows = ACCOUNT[path];
    if (!rows) return [404];
    const [page, limit] = [Number(url.searchParams.get("page")), Number(url.searchParams.get("limit"))];
    const pages = String(Math.ceil(rows.length / limit));
    return [200, rows.slice((page - 1) * limit, page * limit), { "X-Pagination-Page-Count": pages }];
  };
  vi.stubGlobal("fetch", async (address: string, init: RequestInit) => {
    init.signal?.throwIfAborted();
    const url = new URL(address);
    calls.push({
      path: url.pathname,
      headers: init.headers as Record<string, string>,
      body: init.body ? JSON.parse(init.body as string) : null,
    });
    const nth = calls.filter((call) => call.path === url.pathname).length;
    const given = answer(url.pathname, nth);
    const result = given === undefined ? reply(url) : given;
    if (!result) throw new TypeError("Network request failed");
    const [status, body, headers] = result;
    return new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
  });
  return calls;
}

describe("reading a Trakt account", () => {
  let phone: Phone;
  beforeEach(async () => {
    phone = await openPhone();
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    keystore.clear();
    await phone.close();
  });
  const read = async (signal = new AbortController().signal, onCode: (code: TraktCode | null) => void = () => undefined) => {
    await connect(signal, onCode);
    return readTraktAccount(phone.db, signal, () => undefined);
  };
  const revoked = (calls: ReturnType<typeof fakeTrakt>) => calls.filter((call) => call.path === "/oauth/revoke");

  it("waits for the approval and reads every page", async () => {
    const calls = fakeTrakt();
    const codes: (string | undefined)[] = [];
    const plan = await read(undefined, (code) => codes.push(code?.url));

    expect(codes).toEqual(["https://auth.trakt.tv/activate?user_code=AB12CD34", undefined]);
    expect(plan.data.watched_episodes).toHaveLength(303);
    expect(plan.skipped).toBe(0);
    expect(plan.data.lists.map((list) => list.name)).toEqual(["Watchlist", "Weekend", "Watching"]);
    expect(plan.data.items.map((item) => `${item.list_id} ${item.id}`)).toEqual([
      `${DEFAULT_LIST_ID} 1`,
      "trakt-77 2",
      // 10 has ended and is finished, 13 was dropped.
      `${WATCHING_LIST_ID} 11`,
      `${WATCHING_LIST_ID} 12`,
    ]);
    expect(useTrakt.getState()).toMatchObject({ isConnected: true, username: "ann", isInSync: false });
    await disconnect();
    expect(revoked(calls)).toHaveLength(1);
    expect(revoked(calls)[0]?.body?.token).toBe("secret-token");
    expect(keystore.size).toBe(0);
    expect(useTrakt.getState().isConnected).toBe(false);
    // The token only goes to the API, and nothing is ever written there.
    for (const { path, headers, body } of calls) {
      expect(headers.Authorization).toBe(path.startsWith("/oauth") ? undefined : "Bearer secret-token");
      if (!path.startsWith("/oauth")) expect(body).toBeNull();
    }

    await mergeLibrary({ db: phone.db, incoming: plan.data });
    expect((await readLibrary(phone.db)).items).toHaveLength(4);
    fakeTrakt();
    expect(isEmptyPlan(await read())).toBe(true);
  });

  it("goes on after a busy moment and a dropped connection", async () => {
    fakeTrakt((path, call) => {
      if (path === "/oauth/device/token" && call === 1) return null;
      if (path === "/sync/history" && call === 1) return [429, undefined, { "Retry-After": "0.01" }];
      if (path === "/sync/watchlist" && call === 1) return [503, undefined, { "Retry-After": "0.01" }];
      return undefined;
    });
    expect((await read()).data.watched_episodes).toHaveLength(303);
  });

  it("doesn't ask forever when an answer isn't split in pages", async () => {
    const calls = fakeTrakt((path) => (path === "/sync/watched/shows" ? [200, ACCOUNT[path]] : undefined));
    await read();
    expect(calls.filter((call) => call.path === "/sync/watched/shows")).toHaveLength(1);
  });

  it("says so when Trakt refuses, and stays connected", async () => {
    fakeTrakt((path) => (path === "/sync/history" ? [403] : undefined));
    await expect(read()).rejects.toThrow("refused");
    expect(useTrakt.getState().isConnected).toBe(true);
  });

  it("forgets the connection when it was ended on Trakt", async () => {
    fakeTrakt((path) => (path === "/sync/history" ? [401] : undefined));
    await expect(read()).rejects.toThrow("Connect again");
    expect(useTrakt.getState()).toMatchObject({ isConnected: false, error: expect.stringContaining("Connect again") });
    expect(keystore.size).toBe(0);
  });

  it("refreshes an old token once, and keeps the new one", async () => {
    const calls = fakeTrakt();
    await read();
    const [key, saved] = [...keystore][0]!;
    keystore.set(key, JSON.stringify({ ...JSON.parse(saved), expiresAt: Date.now() }));
    const again = () => readTraktAccount(phone.db, new AbortController().signal, () => undefined);
    await Promise.all([again(), again()]);
    const refreshes = calls.filter((call) => call.path === "/oauth/token");
    expect(refreshes).toHaveLength(1);
    expect(refreshes[0]?.body?.refresh_token).toBe("secret-token-refresh");
    expect(keystore.get(key)).toContain("fresh-token-refresh");
  });

  it.each([
    [418, "wasn't approved"],
    [410, "expired"],
  ])("explains a refused or old code (%i)", async (status, message) => {
    fakeTrakt((path) => (path === "/oauth/device/token" ? [status] : undefined));
    await expect(read()).rejects.toThrow(message);
  });

  it("says so without a connection", async () => {
    fakeTrakt(() => null);
    await expect(read()).rejects.toThrow("Couldn't reach Trakt");
  });

  it("stops asking when the user cancels", async () => {
    const calls = fakeTrakt((path) => (path === "/oauth/device/token" ? [400] : undefined));
    const connection = new AbortController();
    const reading = read(connection.signal);
    setTimeout(() => connection.abort(), 50);
    await expect(reading).rejects.toThrow();
    const asked = calls.length;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toHaveLength(asked);
  });
});
