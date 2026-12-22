import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../lib/env";

export const CACHE_TTL = { list: 300, detail: 3600 } as const;

export const cacheControl = (seconds: number) => `public, s-maxage=${seconds}`;

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

function edgeCache(): EdgeCache | undefined {
  const storage = (globalThis as { caches?: { default?: EdgeCache } }).caches;
  return storage?.default;
}

/** Sorted query, no auth: identical requests share one entry regardless of who asks. */
export function cacheKey(url: string): Request {
  const u = new URL(url);
  u.searchParams.sort();
  u.hash = "";
  return new Request(u.toString(), { method: "GET" });
}

/**
 * Edge cache for successful GETs. Routes opt in by setting `Cache-Control`
 * with `s-maxage`. Only the body, content type and cache headers are stored,
 * never CORS or per-user headers.
 */
export const edgeCacheMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const cache = c.req.method === "GET" ? edgeCache() : undefined;
  if (!cache) return next();

  const key = cacheKey(c.req.url);
  const hit = await cache.match(key);
  if (hit) {
    const res = new Response(hit.body, hit); // cached responses are immutable
    res.headers.set("X-Cache", "HIT");
    return res;
  }

  await next();

  const res = c.res;
  const cc = res.headers.get("Cache-Control") ?? "";
  if (res.status !== 200 || !/s-maxage=\d+/.test(cc)) return;

  const stored = new Response(await res.clone().arrayBuffer(), {
    status: 200,
    headers: {
      "Content-Type": res.headers.get("Content-Type") ?? "application/json",
      "Cache-Control": cc,
    },
  });
  const put = cache.put(key, stored).catch(() => {});
  try {
    c.executionCtx.waitUntil(put);
  } catch {
    await put; // no execution context (tests / non-worker runtime)
  }
  c.header("X-Cache", "MISS");
});
