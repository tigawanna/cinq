import type { MediaType } from "../../contract";
import { badRequest } from "../../lib/errors";
import type { DiscoverQueryOut } from "../../schemas/query";
import type { TmdbParams } from "./client";

export const MAX_PAGE = 500;

export function clampPage(value: string | undefined): string {
  const n = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(n) || n < 1) return "1";
  return String(Math.min(n, MAX_PAGE));
}

export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export const DISCOVER_SORTS: Record<MediaType, readonly string[]> = {
  movie: ["primary_release_date.desc", "popularity.desc", "vote_average.desc", "revenue.desc"],
  tv: ["first_air_date.desc", "popularity.desc", "vote_average.desc"],
};

export const DEFAULT_MIN_VOTES = 10;

/**
 * "Latest released" discover params. `query` is already validated by
 * `discoverQuery`; only the sort, which depends on the media type, is checked here.
 */
export function discoverParams(
  type: MediaType,
  query: DiscoverQueryOut,
  now: Date = new Date(),
): TmdbParams {
  const today = todayUtc(now);
  const base: TmdbParams =
    type === "movie"
      ? {
          sort_by: "primary_release_date.desc",
          "primary_release_date.lte": today,
          include_adult: "false",
          include_video: "false",
        }
      : {
          sort_by: "first_air_date.desc",
          "first_air_date.lte": today,
          include_adult: "false",
        };

  const { sort_by, "vote_count.gte": minVotes, ...rest } = query;
  if (sort_by && !DISCOVER_SORTS[type].includes(sort_by)) {
    throw badRequest(`sort_by must be one of ${DISCOVER_SORTS[type].join(", ")}`);
  }

  return {
    ...rest,
    ...base,
    sort_by: sort_by ?? base.sort_by,
    "vote_count.gte": minVotes ?? String(DEFAULT_MIN_VOTES),
  };
}

export const MAX_QUERY_LENGTH = 200;
