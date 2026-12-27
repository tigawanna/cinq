import { TmdbError } from "./errors";
import type { DiscoverQuery, DiscoverSortBy, MediaType } from "./types";

export type TmdbParams = Record<string, string | number | undefined>;

export const MAX_PAGE = 500;
export const MAX_QUERY_LENGTH = 200;
export const DEFAULT_MIN_VOTES = 10;
/** TMDB's number for this kind of release date. */
const DIGITAL_RELEASE = 4;
/** Limited or everywhere. TMDB reads the bar as "or". */
const THEATRICAL_RELEASE = "2|3";
/** TMDB adds at most 20 parts to one response. */
export const MAX_SEASONS_PER_REQUEST = 20;

export const DISCOVER_SORTS: Record<MediaType, readonly DiscoverSortBy[]> = {
  movie: [
    "primary_release_date.desc",
    "primary_release_date.asc",
    "popularity.desc",
    "vote_average.desc",
    "revenue.desc",
  ],
  tv: ["first_air_date.desc", "first_air_date.asc", "popularity.desc", "vote_average.desc"],
};

export function clampPage(page: number | undefined): number {
  if (page === undefined || !Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.trunc(page), MAX_PAGE);
}

export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function isCalendarDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

/**
 * Discover params. Without dates: what is released, newest first. With
 * `released_from` or `released_until`: that range, which may be in the future.
 */
export function discoverParams(
  type: MediaType,
  query: DiscoverQuery,
  now: Date = new Date(),
): TmdbParams {
  const sorts = DISCOVER_SORTS[type];
  if (query.sort_by && !sorts.includes(query.sort_by)) {
    throw new TmdbError("invalid_request", `sort_by must be one of ${sorts.join(", ")}`);
  }
  const { released_from: from, released_until: until } = query;
  for (const date of [from, until]) {
    if (date !== undefined && !isCalendarDate(date)) {
      throw new TmdbError("invalid_request", "dates must look like 2027-01-31");
    }
  }
  const hasRange = from !== undefined || until !== undefined;
  const latest = hasRange ? until : todayUtc(now);
  return {
    page: clampPage(query.page),
    language: query.language,
    region: query.region,
    with_genres: query.with_genres,
    with_original_language: query.with_original_language,
    "vote_count.gte":
      query["vote_count.gte"] ?? (hasRange && !query.in_theatres ? 0 : DEFAULT_MIN_VOTES),
    include_adult: "false",
    ...(type === "movie"
      ? {
          sort_by: query.sort_by ?? "primary_release_date.desc",
          "primary_release_date.gte": from,
          "primary_release_date.lte": latest,
          // The kind alone also gives movies without any digital date. Only the two together are right.
          ...(query.on_digital && {
            with_release_type: DIGITAL_RELEASE,
            "release_date.lte": todayUtc(now),
          }),
          // The primary dates keep out old movies that are shown again.
          ...(query.in_theatres && {
            with_release_type: THEATRICAL_RELEASE,
            "release_date.gte": from,
            "release_date.lte": latest,
          }),
          include_video: "false",
        }
      : {
          sort_by: query.sort_by ?? "first_air_date.desc",
          "first_air_date.gte": from,
          "first_air_date.lte": latest,
        }),
  };
}
