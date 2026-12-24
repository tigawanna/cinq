import { Scalar } from "@scalar/hono-api-reference";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { openAPIRouteHandler } from "hono-openapi";
import { DEFAULT_CORS_ORIGINS, type AppEnv } from "./lib/env";
import { firebaseAuth } from "./middleware/auth";
import { edgeCacheMiddleware } from "./middleware/cache";
import { onError, onNotFound } from "./middleware/errors";
import { rateLimit } from "./middleware/rate-limit";
import { healthRoutes } from "./routes/health";
import { sharedListRoutes } from "./routes/shared-lists";
import { tmdbRoutes } from "./routes/tmdb";

function allowedOrigins(raw: string | undefined): string[] {
  return (raw || DEFAULT_CORS_ORIGINS)
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}

const v1 = new Hono<AppEnv>()
  // Order matters: auth -> rate limit (needs user) -> edge cache -> routes.
  .use("*", firebaseAuth)
  .use("*", rateLimit)
  .use("*", edgeCacheMiddleware)
  .route("/", healthRoutes)
  .route("/tmdb", tmdbRoutes)
  .route("/", sharedListRoutes);

const app = new Hono<AppEnv>()
  .use(
    "*",
    cors({
      // No Origin (native mobile clients): no CORS headers needed.
      origin: (origin, c) => (allowedOrigins(c.env.CORS_ORIGINS).includes(origin) ? origin : null),
      allowMethods: ["GET", "OPTIONS"],
      allowHeaders: ["Authorization", "Content-Type"],
      exposeHeaders: ["Retry-After", "X-Cache"],
      maxAge: 86400,
    }),
  )
  .route("/v1", v1);

// Scalar sidebar sections; a tag left out of every group is hidden. Spread into
// the document because `x-tagGroups` is not in hono-openapi's types.
const tagGroups = {
  "x-tagGroups": [
    { name: "meta", tags: ["meta"] },
    { name: "tmdb", tags: ["discover", "search", "genres", "details"] },
    { name: "shared lists", tags: ["sync", "sharing"] },
  ],
};

// Docs live outside /v1 so auth, rate limit and edge cache do not apply, and
// are added without chaining so they stay out of the RPC `AppType`.
app.get(
  "/openapi.json",
  openAPIRouteHandler(app, {
    documentation: {
      ...tagGroups,
      info: {
        title: "cinq API",
        version: "1.0.0",
        description: "TMDB proxy and shared lists for the cinq apps.",
      },
      components: {
        securitySchemes: {
          firebase: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
            description: "Firebase ID token. Required for shared lists, optional elsewhere.",
          },
        },
      },
      security: [{ firebase: [] }, {}],
    },
    exclude: ["/openapi.json", "/docs"],
  }),
);
app.get("/docs", Scalar({ url: "/openapi.json", pageTitle: "cinq API" }));

app.onError(onError);
app.notFound(onNotFound);

export type AppType = typeof app;
export default app;
