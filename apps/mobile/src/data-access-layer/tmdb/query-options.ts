import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { fetchFilmography, fetchGenres, fetchPeople, fetchSearchPage, TMDB_MAX_PAGE } from "./api";
import { tmdbQueryKeys } from "./collections";
import type { MediaType, SearchType } from "@cinq/tmdb";

/**
 * Plain TanStack Query reads that don't need a collection.
 *
 * - Genres: a tiny static lookup table; a collection would add nothing.
 * - Search: keystroke-driven and throwaway. Results are not joined with
 *   anything or re-read elsewhere, so an infinite query is the simpler tool.
 */

export function genresQueryOptions(type: MediaType) {
  return queryOptions({
    queryKey: tmdbQueryKeys.genres(type),
    queryFn: ({ signal }) => fetchGenres(type, signal),
    staleTime: 1000 * 60 * 60 * 24,
    gcTime: 1000 * 60 * 60 * 24,
    select: (data) => data.genres,
  });
}

export function searchInfiniteQueryOptions(query: string, type: SearchType = "multi") {
  const trimmed = query.trim();
  return infiniteQueryOptions({
    queryKey: tmdbQueryKeys.search(trimmed, type),
    queryFn: ({ pageParam, signal }) => fetchSearchPage(trimmed, type, { page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page < Math.min(last.total_pages, TMDB_MAX_PAGE) ? last.page + 1 : undefined,
    enabled: trimmed.length >= 2,
    staleTime: 1000 * 60 * 2,
  });
}

/** The first page only: typing on finds someone sooner than scrolling. */
export function peopleQueryOptions(query: string) {
  const trimmed = query.trim();
  return queryOptions({
    queryKey: tmdbQueryKeys.people(trimmed),
    queryFn: ({ signal }) => fetchPeople(trimmed, signal),
    enabled: trimmed.length >= 2,
    staleTime: 1000 * 60 * 2,
    select: (data) => data.results,
  });
}

export function filmographyQueryOptions(personId: number) {
  return queryOptions({
    queryKey: tmdbQueryKeys.filmography(personId),
    queryFn: ({ signal }) => fetchFilmography(personId, signal),
    staleTime: 1000 * 60 * 60,
  });
}
