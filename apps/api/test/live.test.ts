/**
 * Optional live smoke test against the real TMDB API.
 * Skipped unless LIVE_TMDB=1. Reads TMDB_API_KEY from apps/api/.dev.vars
 * and never prints it.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import app from "../src/index";

const live = process.env.LIVE_TMDB === "1";

function readDevVars(): Record<string, string> {
  const file = fileURLToPath(new URL("../.dev.vars", import.meta.url));
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m?.[1]) out[m[1]] = (m[2] ?? "").replace(/^["']|["']$/g, "");
  }
  return out;
}

describe.skipIf(!live)("live TMDB smoke", () => {
  const vars = live ? readDevVars() : {};
  const env = { TMDB_API_KEY: vars.TMDB_API_KEY, FIREBASE_PROJECT_ID: "cinq-8ecc6" };

  it.each(["movie", "tv"] as const)(
    "/v1/tmdb/discover/%s returns latest released titles",
    async (type) => {
      expect(Boolean(env.TMDB_API_KEY)).toBe(true);
      const res = await app.request(`/v1/tmdb/discover/${type}`, {}, env);
      const text = await res.text();
      // Assert on booleans so a failure can never print the key.
      expect(text.includes(env.TMDB_API_KEY ?? "\u0000")).toBe(false);
      expect(res.status).toBe(200);
      const body = JSON.parse(text) as {
        results: Array<{ media_type: string; release_date?: string; first_air_date?: string }>;
      };
      expect(body.results.length).toBeGreaterThan(0);
      const today = new Date().toISOString().slice(0, 10);
      for (const r of body.results) {
        expect(r.media_type).toBe(type);
        const date = type === "movie" ? r.release_date : r.first_air_date;
        if (date) expect(date <= today).toBe(true);
      }
    },
  );
});
