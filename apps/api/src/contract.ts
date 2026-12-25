/**
 * Public contract of the cinq API (`/v1`).
 *
 * Pure TypeScript: no Hono, Cloudflare or runtime imports, so any client can
 * `import type { ... } from "@cinq/api/contract"`. The catalogue shapes belong
 * to the TMDB SDK and are re-exported; only what the API itself adds (health,
 * errors, paths) is defined here.
 */
import type { MediaType } from "@cinq/tmdb";

export type * from "@cinq/tmdb";

export const API_VERSION_PREFIX = "/v1" as const;

export interface HealthResponse {
  ok: true;
  service: "cinq-api";
  tmdbConfigured: boolean;
}

export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "not_found"
  | "rate_limited"
  | "upstream_error"
  | "tmdb_not_configured"
  | "auth_unavailable"
  | "internal_error";

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    /** Seconds; present on 429. Also sent as the `Retry-After` header. */
    retryAfter?: number;
  };
}

/** Path builders, handy for clients. */
export const apiPaths = {
  health: () => `/v1/health`,
  discover: (type: MediaType) => `/v1/tmdb/discover/${type}`,
  trending: (type: MediaType) => `/v1/tmdb/trending/${type}`,
  search: () => `/v1/tmdb/search`,
  searchPeople: () => `/v1/tmdb/search/people`,
  filmography: (personId: number | string) => `/v1/tmdb/people/${personId}/filmography`,
  details: (type: MediaType, id: number | string) => `/v1/tmdb/${type}/${id}`,
  recommendations: (type: MediaType, id: number | string) =>
    `/v1/tmdb/${type}/${id}/recommendations`,
  genres: (type: MediaType) => `/v1/tmdb/genres/${type}`,
} as const;
