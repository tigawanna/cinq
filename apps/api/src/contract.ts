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
  | "forbidden"
  | "not_found"
  | "conflict"
  | "list_full"
  | "too_large"
  | "rate_limited"
  | "upstream_error"
  | "tmdb_not_configured"
  | "auth_unavailable"
  | "sharing_unavailable"
  | "internal_error";

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    /** Seconds; present on 429. Also sent as the `Retry-After` header. */
    retryAfter?: number;
  };
}

/* ---------- shared lists: rows as they sit on a member's phone ---------- */

/** Collection `lists`, key `id`. Written by the owner. */
export interface SharedList {
  id: string;
  name: string;
  owner_uid: string;
  created_at: number;
}

/** Collection `members`, see {@link memberKey}. Written by the server only. */
export interface SharedListMember {
  key: string;
  list_id: string;
  uid: string;
  name: string;
  role: "owner" | "editor";
}

/** Collection `items`, see {@link sharedItemKey}. Added or removed, never edited. */
export interface SharedListItem {
  key: string;
  list_id: string;
  id: number;
  media_type: MediaType;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  vote_average: number | null;
  added_at: number;
  added_by: string;
}

/** Collection `marks`, see {@link markKey}. What one person thinks of one title in one list. */
export interface SharedListMark {
  key: string;
  list_id: string;
  id: number;
  media_type: MediaType;
  uid: string;
  watched_at: number | null;
  /** 1 to 5. */
  rating: number | null;
}

export const memberKey = (listId: string, uid: string) => `${listId}/${uid}`;
export const sharedItemKey = (listId: string, type: MediaType, id: number) =>
  `${listId}/${type}:${id}`;
export const markKey = (listId: string, type: MediaType, id: number, uid: string) =>
  `${sharedItemKey(listId, type, id)}/${uid}`;

export interface InviteResponse {
  code: string;
  /** Milliseconds since epoch. */
  expiresAt: number;
}

/** What someone sees before they join. */
export interface InvitePreviewResponse {
  listId: string;
  listName: string;
  ownerName: string;
  memberCount: number;
  isMember: boolean;
}

export interface JoinResponse {
  listId: string;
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
  sync: () => `/v1/sync`,
  list: (listId: string) => `/v1/lists/${listId}`,
  listInvites: (listId: string) => `/v1/lists/${listId}/invites`,
  listMember: (listId: string, uid: string) => `/v1/lists/${listId}/members/${uid}`,
  invite: (code: string) => `/v1/invites/${code}`,
  joinInvite: (code: string) => `/v1/invites/${code}/join`,
} as const;
