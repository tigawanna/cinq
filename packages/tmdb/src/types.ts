import type { z } from "zod";
import type * as schemas from "./schemas";

export type MediaType = "movie" | "tv";
export type SearchType = "multi" | MediaType;
export type TrendingWindow = "day" | "week";

export const MEDIA_TYPES: readonly MediaType[] = ["movie", "tv"];

export function isMediaType(value: unknown): value is MediaType {
  return value === "movie" || value === "tv";
}

/* ---------- responses (inferred from ./schemas) ---------- */

/** TMDB paged response shape, kept as-is. */
export interface Paged<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

export type MovieResult = z.infer<typeof schemas.movieResult>;
export type TvResult = z.infer<typeof schemas.tvResult>;
export type MediaResult = MovieResult | TvResult;
export type ResultFor<T extends MediaType> = T extends "movie" ? MovieResult : TvResult;

export type DiscoverResponse<T extends MediaType = MediaType> = Paged<ResultFor<T>>;
export type TrendingResponse<T extends MediaType = MediaType> = Paged<ResultFor<T>>;
export type RecommendationsResponse<T extends MediaType = MediaType> = Paged<ResultFor<T>>;
/** Multi search never contains `person` results. */
export type SearchResponse = Paged<MediaResult>;

export type Person = z.infer<typeof schemas.person>;
export type PeopleResponse = Paged<Person>;
export type Filmography = z.infer<typeof schemas.filmography>;

export type Genre = z.infer<typeof schemas.genre>;
export type GenresResponse = z.infer<typeof schemas.genresResponse>;
export type Video = z.infer<typeof schemas.video>;
export type CastMember = z.infer<typeof schemas.castMember>;
export type CrewMember = z.infer<typeof schemas.crewMember>;

export type Episode = z.infer<typeof schemas.episode>;
export type ShowEpisodes = z.infer<typeof schemas.showEpisodes>;
export type CountryReleases = z.infer<typeof schemas.countryReleases>;

export type MovieDetails = z.infer<typeof schemas.movieDetails>;
export type TvDetails = z.infer<typeof schemas.tvDetails>;
export type MediaDetails = MovieDetails | TvDetails;
export type DetailsFor<T extends MediaType> = T extends "movie" ? MovieDetails : TvDetails;

/* ---------- request params ---------- */

export interface LanguageQuery {
  /** e.g. "en-US". */
  language?: string;
}

export interface PageLanguageQuery extends LanguageQuery {
  /** 1..500, default 1. Out of range values are clamped. */
  page?: number;
}

export interface CommonQuery extends PageLanguageQuery {
  /** ISO 3166-1 alpha-2, e.g. "KE". */
  region?: string;
}

export type MovieSortBy =
  | "primary_release_date.desc"
  | "primary_release_date.asc"
  | "popularity.desc"
  | "vote_average.desc"
  | "revenue.desc";
export type TvSortBy =
  | "first_air_date.desc"
  | "first_air_date.asc"
  | "popularity.desc"
  | "vote_average.desc";
export type DiscoverSortBy = MovieSortBy | TvSortBy;

export interface DiscoverQuery<T extends MediaType = MediaType> extends CommonQuery {
  /** Comma (AND) or pipe (OR) separated genre ids. */
  with_genres?: string;
  /** ISO 639-1, e.g. "en". */
  with_original_language?: string;
  /** Default: newest released first. */
  sort_by?: T extends "movie" ? MovieSortBy : TvSortBy;
  /** Default 10, or 0 when `released_until` is set: nobody votes on an unreleased title. */
  "vote_count.gte"?: number;
  /** First release (movies) or first episode (shows) on or after this date, YYYY-MM-DD. */
  released_from?: string;
  /** On or before this date. Default: today, unless `released_from` is set. */
  released_until?: string;
  /** Movies only: out on digital by now, in any country, or in `region` if that is given. */
  on_digital?: boolean;
  /** Movies only: those with a date in theatres between `released_from` and `released_until`. */
  in_theatres?: boolean;
}

export interface EpisodesQuery extends LanguageQuery {
  /** 1 to 20 season numbers. 0 is the specials. */
  seasons: readonly number[];
}

export interface TrendingQuery extends CommonQuery {
  /** Default "week". */
  window?: TrendingWindow;
}

export interface PeopleQuery extends PageLanguageQuery {
  query: string;
}

export interface SearchQuery extends CommonQuery {
  query: string;
  /** Default "multi". */
  type?: SearchType;
}
