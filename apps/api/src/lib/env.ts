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

export interface SqlStatementLike {
  bind(...values: unknown[]): SqlStatementLike;
}

/** The part of D1 we use. `batch` is one request to D1, and one transaction. */
export interface SqlDatabaseLike {
  prepare(sql: string): SqlStatementLike;
  batch<T>(statements: SqlStatementLike[]): Promise<{ results: T[] }[]>;
}

export interface Bindings {
  /** Worker secret. TMDB v3 api key or v4 read-access token (JWT, `eyJ...`). */
  TMDB_API_KEY?: string;
  FIREBASE_PROJECT_ID?: string;
  /** Comma separated list of allowed browser origins. */
  CORS_ORIGINS?: string;
  ANON_RATE_LIMITER?: RateLimiterLike;
  USER_RATE_LIMITER?: RateLimiterLike;
  /** D1, with people's lists. Without it those routes answer 503, and the rest works. */
  DB?: SqlDatabaseLike;
}

export interface AuthUser {
  uid: string;
  email?: string;
  name?: string;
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
