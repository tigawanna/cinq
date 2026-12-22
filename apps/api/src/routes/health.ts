import { Hono } from "hono";
import { describeRoute } from "hono-openapi";
import type { HealthResponse } from "../contract";
import type { AppEnv } from "../lib/env";
import { jsonOk } from "../lib/openapi";
import { healthResponse } from "../schemas/responses";

export const healthRoutes = new Hono<AppEnv>().get(
  "/health",
  describeRoute({
    tags: ["meta"],
    summary: "Liveness and configuration check",
    responses: jsonOk(healthResponse),
  }),
  (c) => {
    const body: HealthResponse = {
      ok: true,
      service: "cinq-api",
      tmdbConfigured: Boolean(c.env.TMDB_API_KEY?.trim()),
    };
    c.header("Cache-Control", "no-store");
    return c.json(body);
  },
);
