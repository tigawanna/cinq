import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv, AuthUser, SqlDatabaseLike } from "../lib/env";
import { ApiError } from "../lib/errors";

export function database(c: Context<AppEnv>): SqlDatabaseLike {
  if (!c.env.DB) throw new ApiError(503, "lists_unavailable", "Lists are not set up on the server");
  return c.env.DB;
}

/** Who is asking, and the database. */
export function access(c: Context<AppEnv>): { user: AuthUser; db: SqlDatabaseLike } {
  const { user } = c.var;
  if (!user) throw new ApiError(401, "unauthorized", "Sign in first");
  return { user, db: database(c) };
}

/** For answers that are only for whoever asks. */
export const neverCached = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

/** Comes before the input is checked, so that without a token the answer is always a 401. */
export const signedIn = createMiddleware<AppEnv>(async (c, next) => {
  access(c);
  await next();
});
