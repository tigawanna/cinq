import { TmdbError } from "./errors";
import type { DiscoverQuery, DiscoverSortBy, MediaType } from "./types";

export type TmdbParams = Record<string, string | number | undefined>;

export const MAX_PAGE = 500;
export const MAX_QUERY_LENGTH = 200;
export const DEFAULT_MIN_VOTES = 10;

export const DISCOVER_SORTS: Record<MediaType, readonly DiscoverSortBy[]> = {
  movie: ["primary_release_date.desc", "popularity.desc", "vote_average.desc", "revenue.desc"],
  tv: ["first_air_date.desc", "popularity.desc", "vote_average.desc"],
};

export function clampPage(page: number | undefined): number {
  if (page === undefined || !Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.trunc(page), MAX_PAGE);
}

export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** "Latest released" discover params: nothing unreleased, nothing adult. */
export function discoverParams(
  type: MediaType,
  query: DiscoverQuery,
  now: Date = new Date(),
): TmdbParams {
  const sorts = DISCOVER_SORTS[type];
  if (query.sort_by && !sorts.includes(query.sort_by)) {
    throw new TmdbError("invalid_request", `sort_by must be one of ${sorts.join(", ")}`);
  }
  const today = todayUtc(now);
  return {
    page: clampPage(query.page),
    language: query.language,
    region: query.region,
    with_genres: query.with_genres,
    with_original_language: query.with_original_language,
    "vote_count.gte": query["vote_count.gte"] ?? DEFAULT_MIN_VOTES,
    include_adult: "false",
    ...(type === "movie"
      ? {
          sort_by: query.sort_by ?? "primary_release_date.desc",
          "primary_release_date.lte": today,
          include_video: "false",
        }
      : {
          sort_by: query.sort_by ?? "first_air_date.desc",
          "first_air_date.lte": today,
        }),
  };
}
