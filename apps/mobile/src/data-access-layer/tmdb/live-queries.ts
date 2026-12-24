/**
 * The read API for TMDB data. Components use these hooks; they never touch a
 * collection's state directly.
 *
 * Each hook is a live query over an on-demand collection. Mounting it is what
 * makes the collection fetch: the query's where/orderBy/window becomes the API
 * request (see collections.ts). Because every consumer asks for its own subset,
 * there is no "someone else must have loaded it first" ordering problem.
 */
import { and, eq, useLiveInfiniteQuery, useLiveQuery, type HealthNode } from "@tanstack/react-db";
import { useCallback, useState } from "react";
import { ApiError } from "@/data-access-layer/api/errors";
import {
  detailsCollection,
  discoverCollections,
  recommendationSource,
  recommendationsCollection,
  TMDB_PAGE_SIZE,
  tmdbQueryKeys,
  type DiscoverFeed,
} from "./collections";
import { useRowsWhileLoading } from "@/hooks/use-rows-while-loading";
import { queryClient } from "@/lib/tanstack/query/queryclient";
import type { MediaType } from "@cinq/tmdb";

/** Walks a live query's health tree and returns the newest underlying error. */
export function errorFromHealth(health: HealthNode | undefined): unknown {
  if (!health) return undefined;
  const problem = health.error ?? health.failureReason;
  if (problem) {
    const newest = problem.errors.at(-1) ?? problem;
    return newest.cause ?? new Error(newest.message);
  }
  for (const source of health.sources) {
    const found = errorFromHealth(source);
    if (found) return found;
  }
  return undefined;
}

/** Normalizes anything thrown by the data layer into an ApiError for the UI. */
export function toApiError(error: unknown): ApiError | undefined {
  if (!error) return undefined;
  if (error instanceof ApiError) return error;
  const cause = (error as { cause?: unknown }).cause;
  if (cause instanceof ApiError) return cause;
  return new ApiError({
    status: 0,
    code: "unknown",
    message: error instanceof Error ? error.message : String(error),
  });
}

/**
 * Latest titles for one media type and feed (sort + filters), paged
 * infinitely. `pageSize` matches TMDB's page so one "next page" is (at most)
 * one API request.
 */
export function useDiscoverFeed(type: MediaType, feed: DiscoverFeed) {
  const collection = discoverCollections[type];
  const result = useLiveInfiniteQuery(
    (q) =>
      q
        .from({ item: collection })
        .where(({ item }) =>
          and(
            eq(item.sort_by, feed.sort_by),
            eq(item.with_genres, feed.with_genres),
            eq(item.with_original_language, feed.with_original_language),
            eq(item.vote_count_gte, feed.vote_count_gte),
            eq(item.release, feed.release),
          ),
        )
        .orderBy(({ item }) => item.rank, "asc"),
    {
      // Explicit identity: skips hashing the query IR on every render. Must
      // name every value the query above closes over.
      queryKey: [
        "tmdb-live",
        "discover",
        type,
        feed.sort_by,
        feed.with_genres,
        feed.with_original_language,
        feed.vote_count_gte,
        feed.release,
      ],
      pageSize: TMDB_PAGE_SIZE,
    },
  );

  // Another filter keeps the titles on screen until its own are here.
  const { rows, arePrevious } = useRowsWhileLoading(result.data, result.isLoading);

  const [isRefreshing, setIsRefreshing] = useState(false);
  const liveCollection = result.collection;

  /** Pull-to-refresh: refetch every subset this collection currently has loaded. */
  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      // Mark the cached API pages stale first, or the refetch would be served from them.
      await queryClient.invalidateQueries({
        queryKey: tmdbQueryKeys.discoverPagesRoot(type),
        refetchType: "none",
      });
      await collection.utils.refetch({ throwOnError: false });
    } finally {
      setIsRefreshing(false);
    }
  }, [collection, type]);

  /** Retry after an error: reloads the failed source/request of this live query. */
  const retry = useCallback(async () => {
    try {
      if (!liveCollection) throw new Error("live query not started");
      await liveCollection.reload();
    } catch {
      await collection.utils.refetch({ throwOnError: false });
    }
  }, [collection, liveCollection]);

  const error = toApiError(errorFromHealth(result.health));

  return {
    items: rows,
    /** The titles are still those of the filters before. */
    arePrevious,
    isLoading: result.isLoading,
    /** Nothing to show because the first load failed. */
    isLoadingError: result.isLoadingError || (result.data.length === 0 && !result.isLoading && !!error),
    /** Rows are shown but a refresh / next page failed. */
    isSyncError: result.isSyncError,
    error,
    fetchNextPage: result.fetchNextPage,
    hasNextPage: result.hasNextPage,
    isFetchingNextPage: result.isFetchingNextPage,
    isRefreshing,
    refresh,
    retry,
  };
}

/** Full details for one title. */
export function useTitleDetails(type: MediaType, id: number) {
  const result = useLiveQuery({
    // Explicit identity: skips hashing the query IR on every render.
    queryKey: ["tmdb-live", "details", type, id],
    query: (q) =>
      q
        .from({ details: detailsCollection })
        .where(({ details }) => and(eq(details.media_type, type), eq(details.id, id)))
        .findOne(),
  });

  const liveCollection = result.collection;
  const retry = useCallback(() => liveCollection.reload(), [liveCollection]);

  return {
    details: result.data,
    isLoading: result.isLoading,
    isLoadingError: result.isLoadingError,
    error: toApiError(errorFromHealth(result.health)),
    retry,
  };
}

/** First page of recommendations for a title. */
export function useRecommendations(type: MediaType, id: number) {
  const source = recommendationSource(type, id);
  const result = useLiveQuery({
    queryKey: ["tmdb-live", "recommendations", source],
    query: (q) =>
      q
        .from({ rec: recommendationsCollection })
        .where(({ rec }) => eq(rec.source, source))
        .orderBy(({ rec }) => rec.rank, "asc")
        .limit(TMDB_PAGE_SIZE),
  });

  return {
    items: result.data,
    isLoading: result.isLoading,
    error: toApiError(errorFromHealth(result.health)),
  };
}
