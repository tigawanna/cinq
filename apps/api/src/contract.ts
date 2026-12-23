/**
 * Public contract of the cinq API (`/v1`).
 *
 * Pure TypeScript: no Hono, Cloudflare or runtime imports, so any client
 * (Expo app, web app) can `import type { ... } from "@cinq/api/contract"`.
 */

export type MediaType = "movie" | "tv";
export type SearchType = "multi" | MediaType;
export type TrendingWindow = "day" | "week";

export const API_VERSION_PREFIX = "/v1" as const;

/** TMDB paged response shape, kept as-is. */
export interface Paged<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

interface MediaBase {
  id: number;
  media_type: MediaType;
  adult?: boolean;
  backdrop_path: string | null;
  poster_path: string | null;
  genre_ids?: number[];
  original_language: string;
  overview: string;
  popularity: number;
  vote_average: number;
  vote_count: number;
}

export interface MovieResult extends MediaBase {
  media_type: "movie";
  title: string;
  original_title: string;
  /** YYYY-MM-DD, may be empty string. */
  release_date: string;
  video?: boolean;
}

export interface TvResult extends MediaBase {
  media_type: "tv";
  name: string;
  original_name: string;
  /** YYYY-MM-DD, may be empty string. */
  first_air_date: string;
  origin_country?: string[];
}

export type MediaResult = MovieResult | TvResult;
export type ResultFor<T extends MediaType> = T extends "movie" ? MovieResult : TvResult;

export type DiscoverResponse<T extends MediaType = MediaType> = Paged<ResultFor<T>>;
export type TrendingResponse<T extends MediaType = MediaType> = Paged<ResultFor<T>>;
export type RecommendationsResponse<T extends MediaType = MediaType> = Paged<ResultFor<T>>;
/** Multi search never contains `person` results. */
export type SearchResponse = Paged<MediaResult>;

export interface Genre {
  id: number;
  name: string;
}

export interface GenresResponse {
  genres: Genre[];
}

export interface Video {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official?: boolean;
  published_at?: string;
}

export interface CastMember {
  id: number;
  name: string;
  character?: string;
  profile_path: string | null;
  order?: number;
}

export interface CrewMember {
  id: number;
  name: string;
  job: string;
  department: string;
  profile_path: string | null;
}

interface DetailsExtras {
  genres: Genre[];
  status?: string;
  tagline?: string | null;
  homepage?: string | null;
  videos?: { results: Video[] };
  credits?: { cast: CastMember[]; crew: CrewMember[] };
  external_ids?: Record<string, string | number | null>;
}

export interface MovieDetails extends Omit<MovieResult, "genre_ids">, DetailsExtras {
  runtime: number | null;
  imdb_id?: string | null;
  budget?: number;
  revenue?: number;
}

export interface TvDetails extends Omit<TvResult, "genre_ids">, DetailsExtras {
  number_of_seasons: number;
  number_of_episodes: number;
  episode_run_time?: number[];
  last_air_date?: string | null;
  in_production?: boolean;
  seasons?: Array<{
    id: number;
    name: string;
    season_number: number;
    episode_count: number;
    air_date: string | null;
    poster_path: string | null;
  }>;
}

export type DetailsFor<T extends MediaType> = T extends "movie" ? MovieDetails : TvDetails;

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

/* ---------- request query params ---------- */

export interface CommonQuery {
  /** 1..500, default 1. */
  page?: number;
  /** e.g. "en-US". */
  language?: string;
  /** ISO 3166-1 alpha-2, e.g. "KE". */
  region?: string;
}

export type MovieSortBy =
  | "primary_release_date.desc"
  | "popularity.desc"
  | "vote_average.desc"
  | "revenue.desc";
export type TvSortBy = "first_air_date.desc" | "popularity.desc" | "vote_average.desc";

export interface DiscoverQuery<T extends MediaType = MediaType> extends CommonQuery {
  /** Comma (AND) or pipe (OR) separated genre ids. */
  with_genres?: string;
  /** ISO 639-1, e.g. "en". */
  with_original_language?: string;
  /** Default: newest released first. */
  sort_by?: T extends "movie" ? MovieSortBy : TvSortBy;
  /** Default 10. */
  "vote_count.gte"?: number;
}

export interface TrendingQuery extends CommonQuery {
  /** Default "week". */
  window?: TrendingWindow;
}

export interface SearchQuery extends CommonQuery {
  query: string;
  /** Default "multi". */
  type?: SearchType;
}

/** Path builders, handy for clients. */
export const apiPaths = {
  health: () => `/v1/health`,
  discover: (type: MediaType) => `/v1/tmdb/discover/${type}`,
  trending: (type: MediaType) => `/v1/tmdb/trending/${type}`,
  search: () => `/v1/tmdb/search`,
  details: (type: MediaType, id: number | string) => `/v1/tmdb/${type}/${id}`,
  recommendations: (type: MediaType, id: number | string) =>
    `/v1/tmdb/${type}/${id}/recommendations`,
  genres: (type: MediaType) => `/v1/tmdb/genres/${type}`,
} as const;

/** TMDB image CDN helper. */
export function tmdbImageUrl(path: string | null | undefined, size = "w500"): string | null {
  return path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
}
