/**
 * Worker bindings and Hono variables.
 *
 * Bindings are typed by hand (not via the generated `CloudflareBindings`) so
 * that `AppType` stays importable from clients that do not have
 * `@cloudflare/workers-types` installed.
 */

/** Minimal shape of the Workers Rate Limiting binding. */
export interface RateLimiterLike {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Bindings {
  /** Worker secret. TMDB v3 api key or v4 read-access token (JWT, `eyJ...`). */
  TMDB_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  /** Comma separated list of allowed browser origins. */
  CORS_ORIGINS?: string;
  ANON_RATE_LIMITER?: RateLimiterLike;
  USER_RATE_LIMITER?: RateLimiterLike;
}

export interface AuthUser {
  uid: string;
  email?: string;
  /** When the token expires, in Unix seconds. */
  expiresAt: number;
}

export interface Variables {
  user: AuthUser | null;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: Variables;
}

export const DEFAULT_CORS_ORIGINS = "http://localhost:3074,http://localhost:3072";
/** Must match `simple.period` of the rate limit bindings in wrangler.jsonc. */
export const RATE_LIMIT_PERIOD_SECONDS = 60;
