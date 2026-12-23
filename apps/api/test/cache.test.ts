import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { cacheKey } from "../src/middleware/cache";
import { FAKE_KEY, makeCtx, makeEnv, makeLimiter, mockTmdb, request, stubCaches } from "./helpers";

afterEach(() => vi.unstubAllGlobals());

const body = { page: 1, results: [{ id: 1, title: "A" }], total_pages: 1, total_results: 1 };

describe("edge cache", () => {
  it("miss stores via waitUntil, then hit skips TMDB", async () => {
    const { store, cache } = stubCaches();
    const fetchMock = mockTmdb(body);

    const first = makeCtx();
    const res1 = await request("/v1/tmdb/discover/movie?page=2&language=en-US", { ctx: first.ctx });
    expect(res1.status).toBe(200);
    expect(res1.headers.get("x-cache")).toBe("MISS");
    await first.flush();
    expect(cache.put).toHaveBeenCalledTimes(1);

    // Same query, different param order: same cache entry.
    const res2 = await request("/v1/tmdb/discover/movie?language=en-US&page=2");
    expect(res2.status).toBe(200);
    expect(res2.headers.get("x-cache")).toBe("HIT");
    expect(await res2.json()).toEqual(await res1.json());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    for (const [url, res] of store) {
      expect(url.includes(FAKE_KEY)).toBe(false);
      expect(res.headers.get("cache-control")).toBe("public, s-maxage=300");
      expect(res.headers.get("access-control-allow-origin")).toBeNull();
    }
  });

  it("rate limiting runs before the cache", async () => {
    stubCaches();
    mockTmdb(body);
    const warm = makeCtx();
    await request("/v1/tmdb/genres/movie", { ctx: warm.ctx });
    await warm.flush();
    const res = await request("/v1/tmdb/genres/movie", {
      env: makeEnv({ ANON_RATE_LIMITER: makeLimiter(false) }),
    });
    expect(res.status).toBe(429);
  });

  it("errors are not cached", async () => {
    const { cache } = stubCaches();
    mockTmdb({}, 500);
    const ctx = makeCtx();
    expect((await request("/v1/tmdb/discover/movie", { ctx: ctx.ctx })).status).toBe(502);
    await ctx.flush();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("cache key is the sorted URL with nothing else", () => {
    expect(cacheKey("https://api.example/v1/tmdb/search?type=tv&query=x#frag").url).toBe(
      "https://api.example/v1/tmdb/search?query=x&type=tv",
    );
  });

  it("CORS headers are still added on a cache hit", async () => {
    stubCaches();
    mockTmdb(body);
    const warm = makeCtx();
    await request("/v1/tmdb/trending/movie", { ctx: warm.ctx });
    await warm.flush();
    const res = await request("/v1/tmdb/trending/movie", {
      headers: { Origin: "http://localhost:3074" },
    });
    expect(res.headers.get("x-cache")).toBe("HIT");
    expect(res.headers.get("access-control-allow-origin")).toBe("http://localhost:3074");
  });
});
