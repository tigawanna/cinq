import { apiGet } from "@/data-access-layer/api/client";
import type {
  CommonParams,
  DiscoverParams,
  GenresResponse,
  MediaDetails,
  MediaSummary,
  MediaType,
  PagedResponse,
  SearchType,
  TrendingWindow,
} from "./types";

/**
 * Thin, typed wrappers over the `/v1` endpoints. Components never call these
 * directly: reads go through the collections / query options in this folder.
 */

export { TMDB_MAX_PAGE } from "./paging";

export function fetchDiscoverPage(
  type: MediaType,
  params: DiscoverParams,
  signal?: AbortSignal,
) {
  return apiGet<PagedResponse<MediaSummary>>(`/v1/tmdb/discover/${type}`, {
    params: { ...params },
    signal,
  });
}

export function fetchTrendingPage(
  type: MediaType,
  window: TrendingWindow,
  params: CommonParams = {},
  signal?: AbortSignal,
) {
  return apiGet<PagedResponse<MediaSummary>>(`/v1/tmdb/trending/${type}`, {
    params: { ...params, window },
    signal,
  });
}

export function fetchSearchPage(
  query: string,
  type: SearchType,
  params: CommonParams = {},
  signal?: AbortSignal,
) {
  return apiGet<PagedResponse<MediaSummary>>("/v1/tmdb/search", {
    params: { ...params, query, type },
    signal,
  });
}

export function fetchDetails(type: MediaType, id: number, signal?: AbortSignal) {
  return apiGet<MediaDetails>(`/v1/tmdb/${type}/${id}`, { signal });
}

export function fetchRecommendationsPage(
  type: MediaType,
  id: number,
  params: CommonParams = {},
  signal?: AbortSignal,
) {
  return apiGet<PagedResponse<MediaSummary>>(`/v1/tmdb/${type}/${id}/recommendations`, {
    params: { ...params },
    signal,
  });
}

export function fetchGenres(type: MediaType, signal?: AbortSignal) {
  return apiGet<GenresResponse>(`/v1/tmdb/genres/${type}`, { signal });
}
