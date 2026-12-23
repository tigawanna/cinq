export type TmdbErrorCode =
  /** The caller gave no key. Nothing was sent. */
  | "missing_key"
  /** TMDB rejected the key (401/403). */
  | "invalid_key"
  /** Bad arguments. Nothing was sent. */
  | "invalid_request"
  | "not_found"
  | "rate_limited"
  /** Any other non-2xx from TMDB. */
  | "upstream_error"
  /** No response at all: offline, DNS, blocked. */
  | "network_error"
  | "invalid_response";

/**
 * Every failure of the SDK, except aborts (those pass through untouched).
 * Messages never contain the request URL, because a v3 key is part of it.
 */
export class TmdbError extends Error {
  constructor(
    readonly code: TmdbErrorCode,
    message: string,
    /** TMDB's HTTP status, when there was a response. */
    readonly status?: number,
    /** Seconds until a retry is allowed, if TMDB said so. */
    readonly retryAfter?: number,
  ) {
    super(message);
    this.name = "TmdbError";
  }
}
