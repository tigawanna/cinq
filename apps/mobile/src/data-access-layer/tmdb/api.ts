import type {
  DiscoverQuery,
  MediaType,
  PageLanguageQuery,
  SearchType,
  TrendingQuery,
} from "@cinq/tmdb";
import { withTmdb } from "./sources";

/**
 * Catalogue requests. Components never call these directly: reads go through
 * the collections / query options in this folder. Whether TMDB or the Cinq API
 * answers is decided per request, in ./sources.
 */

export { TMDB_MAX_PAGE } from "./paging";

export function fetchDiscoverPage(type: MediaType, query: DiscoverQuery, signal?: AbortSignal) {
  return withTmdb((tmdb) => tmdb.discover(type, query, { signal }));
}

export function fetchTrendingPage(type: MediaType, query: TrendingQuery, signal?: AbortSignal) {
  return withTmdb((tmdb) => tmdb.trending(type, query, { signal }));
}

export function fetchSearchPage(
  query: string,
  type: SearchType,
  { page }: { page?: number } = {},
  signal?: AbortSignal,
) {
  return withTmdb((tmdb) => tmdb.search({ query, type, page }, { signal }));
}

export function fetchPeople(query: string, signal?: AbortSignal) {
  return withTmdb((tmdb) => tmdb.searchPeople({ query }, { signal }));
}

/** The movies and shows someone acted in. */
export function fetchFilmography(personId: number, signal?: AbortSignal) {
  return withTmdb((tmdb) => tmdb.filmography(personId, {}, { signal }));
}

export function fetchDetails<T extends MediaType>(type: T, id: number, signal?: AbortSignal) {
  return withTmdb((tmdb) => tmdb.details(type, id, {}, { signal }));
}

/** The episodes of up to 20 seasons. */
export function fetchEpisodes(id: number, seasons: readonly number[], signal?: AbortSignal) {
  return withTmdb((tmdb) => tmdb.episodes(id, { seasons }, { signal }));
}

export function fetchRecommendationsPage(
  type: MediaType,
  id: number,
  query: PageLanguageQuery = {},
  signal?: AbortSignal,
) {
  return withTmdb((tmdb) => tmdb.recommendations(type, id, query, { signal }));
}

export function fetchGenres(type: MediaType, signal?: AbortSignal) {
  return withTmdb((tmdb) => tmdb.genres(type, {}, { signal }));
}
