import type { TmdbError } from "@cinq/tmdb";
import type { ApiErrorCode } from "../contract";

export type ApiErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500 | 502 | 503;

export class ApiError extends Error {
  constructor(
    readonly status: ApiErrorStatus,
    readonly code: ApiErrorCode,
    message: string,
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const badRequest = (message: string) => new ApiError(400, "bad_request", message);
export const forbidden = (message: string) => new ApiError(403, "forbidden", message);
export const notFound = (message = "Not found") => new ApiError(404, "not_found", message);

/**
 * What a client sees when the SDK fails. A rejected key or a TMDB rate limit is
 * our problem, not the client's, so both are a plain 502.
 */
export function fromTmdbError(err: TmdbError): ApiError {
  switch (err.code) {
    case "missing_key":
      return new ApiError(503, "tmdb_not_configured", "TMDB is not configured on the server");
    case "invalid_request":
      return badRequest(err.message);
    case "not_found":
      return notFound(err.message);
    default:
      return new ApiError(502, "upstream_error", err.message);
  }
}
