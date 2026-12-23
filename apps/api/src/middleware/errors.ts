import { TmdbError } from "@cinq/tmdb";
import type { Context } from "hono";
import type { ApiErrorBody } from "../contract";
import type { AppEnv } from "../lib/env";
import { ApiError, fromTmdbError } from "../lib/errors";

export function errorResponse(c: Context<AppEnv>, err: ApiError) {
  const body: ApiErrorBody = { error: { code: err.code, message: err.message } };
  if (err.retryAfter !== undefined) {
    body.error.retryAfter = err.retryAfter;
    c.header("Retry-After", String(err.retryAfter));
  }
  c.header("Cache-Control", "no-store");
  return c.json(body, err.status);
}

export function onError(err: Error, c: Context<AppEnv>) {
  if (err instanceof ApiError) return errorResponse(c, err);
  if (err instanceof TmdbError) return errorResponse(c, fromTmdbError(err));
  // Log the error type only: messages from fetch can embed URLs.
  console.error("unhandled error", err?.name);
  return errorResponse(c, new ApiError(500, "internal_error", "Internal server error"));
}

export function onNotFound(c: Context<AppEnv>) {
  return errorResponse(c, new ApiError(404, "not_found", "Route not found"));
}
