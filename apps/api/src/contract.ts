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
  | "lists_unavailable"
  | "too_large"
  | "busy"
  | "internal_error";

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    /** Seconds; present on 429. Also sent as the `Retry-After` header. */
    retryAfter?: number;
  };
}

/* ---------- lists ---------- */

export type ListVisibility = "private" | "friends" | "public";

/** A list as phones sync it. */
export interface ListRow {
  id: string;
  /** Null: the default list, never renamed. */
  name: string | null;
  visibility: ListVisibility;
  /** Whether others see what the owner has watched. */
  show_status: boolean;
  created_at: number;
}

export interface ListItemRow {
  /** `${list_id}/${media_type}:${tmdb_id}` */
  key: string;
  list_id: string;
  media_type: MediaType;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  vote_average: number | null;
  added_at: number;
  status: "watching" | "watched" | null;
  status_at: number | null;
}

export interface Friend {
  uid: string;
  name: string;
}

export interface FriendInvite {
  code: string;
  expiresAt: number;
}

/** A friend's list in the overview: what it is and how much is new, without titles. */
export interface FriendList {
  owner: Friend;
  id: string;
  name: string | null;
  /** Titles in it. */
  count: number;
  /** Changes since you last read it. Before the first time: everything in it. */
  changes: number;
  pinned: boolean;
}

export interface FriendListsResponse {
  /** The first page also has every list you pinned, so a later page can have one of those again. */
  lists: FriendList[];
  /** Pass as `after` for the next friends. Null: these were all. */
  next: string | null;
}

export interface SharedListItem extends ListItemRow {
  /** Above `reader.seen`: added or changed since they last looked. */
  seq: number;
}

/** One page of someone's list, as it looks to whoever asks. */
export interface ReadListResponse {
  list: Pick<ListRow, "id" | "name" | "visibility" | "show_status"> & { owner: Friend };
  /** What was added or changed after `after`, oldest change first. */
  items: SharedListItem[];
  /** What we remember for whoever asks. `seen` is 0 before the first time. */
  reader: { seen: number; pinned: boolean };
  /** Keys of titles that were taken out. */
  removed: string[];
  cursor: number;
  hasMore: boolean;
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
  friendLists: () => `/v1/lists/friends`,
  list: (uid: string, listId: string) =>
    `/v1/lists/${encodeURIComponent(uid)}/${encodeURIComponent(listId)}`,
  readMark: (uid: string, listId: string) => `${apiPaths.list(uid, listId)}/read`,
  friends: () => `/v1/friends`,
  friend: (uid: string) => `/v1/friends/${encodeURIComponent(uid)}`,
  friendInvites: () => `/v1/friends/invites`,
  friendInvite: (code: string) => `/v1/friends/invites/${code}`,
  account: () => `/v1/account`,
} as const;
