/**
 * Response types for the Cinq API (`/v1`), mirrored by hand from the API
 * contract.
 *
 * TODO: import these from `@cinq/api/contract` once apps/api publishes it,
 * and delete this file.
 */

export type MediaType = "movie" | "tv";

export const MEDIA_TYPES: readonly MediaType[] = ["movie", "tv"] as const;

export function isMediaType(value: unknown): value is MediaType {
  return value === "movie" || value === "tv";
}

interface MediaSummaryBase {
  id: number;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  genre_ids: number[];
  original_language: string;
  popularity: number;
}

export interface MovieSummary extends MediaSummaryBase {
  media_type: "movie";
  title: string;
  release_date: string;
}

export interface TvSummary extends MediaSummaryBase {
  media_type: "tv";
  name: string;
  first_air_date: string;
}

export type MediaSummary = MovieSummary | TvSummary;

export interface PagedResponse<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

/** Common params every endpoint accepts. */
export interface CommonParams {
  /** 1..500 */
  page?: number;
  language?: string;
  region?: string;
}

export type MovieSortBy =
  | "popularity.desc"
  | "vote_average.desc"
  | "primary_release_date.desc"
  | "revenue.desc";

export type TvSortBy = "popularity.desc" | "vote_average.desc" | "first_air_date.desc";

export type DiscoverSortBy = MovieSortBy | TvSortBy;

/** `GET /v1/tmdb/discover/:type`: latest released titles, newest first by default. */
export interface DiscoverParams extends CommonParams {
  /** Comma-separated genre ids (AND), as TMDB expects. */
  with_genres?: string;
  with_original_language?: string;
  sort_by?: DiscoverSortBy;
  "vote_count.gte"?: number;
}

export type TrendingWindow = "day" | "week";

/** `GET /v1/tmdb/search?type=` (multi excludes people). */
export type SearchType = "multi" | MediaType;

export interface Genre {
  id: number;
  name: string;
}

/** `GET /v1/tmdb/genres/:type` */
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

export interface ExternalIds {
  imdb_id?: string | null;
  facebook_id?: string | null;
  instagram_id?: string | null;
  twitter_id?: string | null;
  tvdb_id?: number | null;
}

/** Fields `append_to_response=videos,credits,external_ids` adds. */
interface DetailsAppends {
  genres: Genre[];
  tagline?: string | null;
  status?: string;
  homepage?: string | null;
  videos?: { results: Video[] };
  credits?: { cast: CastMember[]; crew?: CrewMember[] };
  external_ids?: ExternalIds;
}

export interface MovieDetails extends Omit<MovieSummary, "genre_ids">, DetailsAppends {
  runtime: number | null;
  budget?: number;
  revenue?: number;
  original_title?: string;
  imdb_id?: string | null;
}

export interface TvDetails extends Omit<TvSummary, "genre_ids">, DetailsAppends {
  episode_run_time: number[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  original_name?: string;
  last_air_date?: string | null;
}

/** `GET /v1/tmdb/:type/:id` */
export type MediaDetails = MovieDetails | TvDetails;
