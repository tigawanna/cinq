/**
 * TanStack DB collections for TMDB data, using query-driven sync.
 *
 * Every collection here is `syncMode: "on-demand"`: it holds no rows until a
 * live query (`useLiveQuery` / `useLiveInfiniteQuery`) asks for a subset. The
 * live query's `where` / `orderBy` / `limit` / cursor reach `queryFn` as
 * `ctx.meta.loadSubsetOptions`, and we translate them into `/v1` API params.
 * See ./README.md for the full design and the lifetime rules.
 *
 * Collections are created ONCE, here, at module scope. Never create one in a
 * component or hook.
 */
import { DAYS_IN_THEATRES } from "@/data-access-layer/library/progress/progress-rows";
import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/tanstack/query/queryclient";
import { BasicIndex, createCollection } from "@tanstack/db";
import {
  parseLoadSubsetOptions,
  queryCollectionOptions,
  type SimpleComparison,
} from "@tanstack/query-db-collection";
import { ApiError } from "@/data-access-layer/api/errors";
import { addDays, localToday } from "@/lib/calendar-date";
import { fetchDetails, fetchDiscoverPage, fetchRecommendationsPage } from "./api";
import { loadRankedPages } from "./paging";
import type {
  DiscoverQuery,
  DiscoverSortBy,
  MediaDetails,
  MediaResult,
  MediaType,
} from "@cinq/tmdb";

export { TMDB_PAGE_SIZE } from "./paging";

/**
 * Query-cache prefixes, for invalidation / persistence filters. Every subset
 * key of a collection starts with its base key.
 */
export const tmdbQueryKeys = {
  all: ["tmdb"] as const,
  discover: (type: MediaType) => ["tmdb", "discover", type] as const,
  recommendations: ["tmdb", "recommendations"] as const,
  details: ["tmdb", "details"] as const,
  /** Raw API pages backing the discover collection (sibling of its row key). */
  discoverPagesRoot: (type: MediaType) => ["tmdb", "pages", "discover", type] as const,
  discoverPages: (type: MediaType, feedId: string, page: number) =>
    ["tmdb", "pages", "discover", type, feedId, page] as const,
  /** Raw response backing the details collection; this is what gets prefetched. */
  detailsResponse: (type: MediaType, id: number) => ["tmdb", "pages", "details", type, id] as const,
  recommendationPages: (source: string, page: number) =>
    ["tmdb", "pages", "recommendations", source, page] as const,
  genres: (type: MediaType) => ["tmdb", "genres", type] as const,
  search: (query: string, type: string) => ["tmdb", "search", type, query] as const,
  people: (query: string) => ["tmdb", "people", query] as const,
  filmography: (personId: number) => ["tmdb", "filmography", personId] as const,
};

// ---------------------------------------------------------------------------
// Lifetimes (read this before changing any of the numbers)
// ---------------------------------------------------------------------------

/**
 * Collection `gcTime`: 0 DISABLES garbage collection of the collection itself.
 *
 * The old setup lost rows because a collection with no subscribers was GC'd
 * (status `cleaned-up`) while another screen still expected to read it
 * imperatively. These are app-lifetime singletons, so we never let TanStack DB
 * tear them down. Memory stays bounded anyway: on-demand subsets are released
 * when the live query that requested them goes away, and each subset's Query
 * cache entry is collected after `SUBSET_GC_TIME` below.
 */
const COLLECTION_GC_TIME = 0;

/**
 * Query cache lifetime of one loaded subset (one API page window). Switching
 * Movies/Shows or leaving a detail screen unmounts the live query; coming back
 * within this window rematerializes rows from cache with no network request.
 */
const SUBSET_GC_TIME = 30 * 60 * 1000;

/** Discover/recommendation pages are "fresh" for 5 minutes. */
const FEED_STALE_TIME = 5 * 60 * 1000;

/** Title details barely change; one hour. */
const DETAILS_STALE_TIME = 60 * 60 * 1000;

/**
 * `queryCollectionOptions` treats `gcTime` as the TanStack Query option (it is
 * removed from the collection config), so the collection's own GC time is set
 * on the returned options instead.
 */
function appLifetime<T extends object>(options: T): T & { gcTime: number } {
  return { ...options, gcTime: COLLECTION_GC_TIME };
}

/** Don't hammer the API on 4xx (incl. 429); retry network/5xx twice. */
function retryTransient(failureCount: number, error: unknown) {
  if (error instanceof ApiError) return error.isTransient && failureCount < 2;
  return failureCount < 2;
}

// ---------------------------------------------------------------------------
// Translating loadSubsetOptions into API params
// ---------------------------------------------------------------------------

function eqValue(filters: SimpleComparison[], field: string): unknown {
  return filters.find((f) => f.operator === "eq" && f.field.length === 1 && f.field[0] === field)
    ?.value;
}

/**
 * API pages are cached in Query under a SIBLING prefix (`["tmdb", "pages", ...]`,
 * not beneath a collection's row key), so overlapping subset windows (the
 * peek row of one window is the first row of the next) reuse one request.
 */
function fetchPageCached<T>(queryKey: readonly unknown[], fetcher: (signal: AbortSignal) => Promise<T>) {
  return queryClient.fetchQuery({
    queryKey,
    queryFn: ({ signal }) => fetcher(signal),
    staleTime: FEED_STALE_TIME,
    gcTime: SUBSET_GC_TIME,
    retry: retryTransient,
  });
}

// ---------------------------------------------------------------------------
// Discover: one collection per media type
// ---------------------------------------------------------------------------

/**
 * The server-side filters of a discover feed. They are stamped onto every row
 * so the live query can filter on them with plain `eq(...)`, and `queryFn`
 * reads them back out of `where` to build `/v1/tmdb/discover/:type` params.
 * Empty string / 0 mean "not set".
 */
export interface DiscoverFeed {
  sort_by: DiscoverSortBy;
  /** Comma-separated genre ids, sorted ascending. */
  with_genres: string;
  with_original_language: string;
  vote_count_gte: number;
  release: ReleaseWindow;
}

/** Released titles, movies that are in theatres or on digital, or a stretch of time ahead. Turned into dates only when a page is fetched. */
export type ReleaseWindow = "released" | "theatres" | "digital" | "next_30_days" | "this_year" | "next_year" | "all_upcoming";

export function releaseDates(
  window: ReleaseWindow,
  today: string,
): Pick<DiscoverQuery, "released_from" | "released_until" | "on_digital" | "in_theatres"> {
  const year = Number(today.slice(0, 4));
  const tomorrow = addDays(today, 1);
  switch (window) {
    case "theatres":
      return { in_theatres: true, released_from: addDays(today, -DAYS_IN_THEATRES), released_until: today };
    case "digital":
      return { on_digital: true };
    case "next_30_days":
      return { released_from: tomorrow, released_until: addDays(today, 30) };
    case "this_year":
      return { released_from: tomorrow, released_until: `${year}-12-31` };
    case "next_year":
      return { released_from: `${year + 1}-01-01`, released_until: `${year + 1}-12-31` };
    case "all_upcoming":
      return { released_from: tomorrow };
    default:
      // What the server and the SDK give without dates.
      return {};
  }
}

export type DiscoverRow = MediaResult &
  DiscoverFeed & {
    /** `${feedId}|${media_type}:${id}`. See README for why the feed is in the key. */
    key: string;
    /** 0-based position in the server's ordering for this feed. */
    rank: number;
  };

export function discoverFeedId(feed: DiscoverFeed): string {
  return [
    feed.sort_by,
    feed.with_genres || "-",
    feed.with_original_language || "-",
    feed.vote_count_gte || 0,
    feed.release,
  ].join(";");
}

function feedFromFilters(type: MediaType, filters: SimpleComparison[]): DiscoverFeed {
  const sortBy = eqValue(filters, "sort_by");
  return {
    sort_by:
      typeof sortBy === "string"
        ? (sortBy as DiscoverSortBy)
        : type === "movie"
          ? "primary_release_date.desc"
          : "first_air_date.desc",
    with_genres: String(eqValue(filters, "with_genres") ?? ""),
    with_original_language: String(eqValue(filters, "with_original_language") ?? ""),
    vote_count_gte: Number(eqValue(filters, "vote_count_gte") ?? 0) || 0,
    release: (eqValue(filters, "release") as ReleaseWindow | undefined) ?? "released",
  };
}

function feedToParams(feed: DiscoverFeed): DiscoverQuery {
  return {
    sort_by: feed.sort_by,
    with_genres: feed.with_genres || undefined,
    with_original_language: feed.with_original_language || undefined,
    "vote_count.gte": feed.vote_count_gte > 0 ? feed.vote_count_gte : undefined,
    ...releaseDates(feed.release, localToday()),
  };
}

function createDiscoverCollection(type: MediaType) {
  const collection = createCollection(
    appLifetime(queryCollectionOptions<DiscoverRow>({
      id: `tmdb-discover-${type}`,
      // Static key: in on-demand mode query-db-collection appends the exact
      // subset (demand) key, so each where/orderBy/window gets its own entry.
      queryKey: ["tmdb", "discover", type],
      queryClient,
      syncMode: "on-demand",
      startSync: true,
      gcTime: SUBSET_GC_TIME,
      staleTime: FEED_STALE_TIME,
      retry: retryTransient,
      getKey: (row) => row.key,
      queryFn: async (ctx) => {
        const options = ctx.meta?.loadSubsetOptions;
        const { filters } = parseLoadSubsetOptions(options);
        const feed = feedFromFilters(type, filters);
        const feedId = discoverFeedId(feed);
        const params = feedToParams(feed);
        const ranked = await loadRankedPages(options, (page) =>
          // With the dates: tomorrow the same filter is another request.
          fetchPageCached(tmdbQueryKeys.discoverPages(type, `${feedId};${localToday()}`, page), (signal) =>
            fetchDiscoverPage(type, { ...params, page }, signal),
          ),
        );
        return ranked.map(({ item, rank }) => ({
          ...item,
          // The API always sets media_type; keep the path's type authoritative.
          media_type: type,
          ...feed,
          rank,
          key: `${feedId}|${type}:${item.id}`,
        })) as DiscoverRow[];
      },
    })),
  );
  // orderBy(rank) + limit needs an ordered index for lazy, page-by-page
  // loading. Without it DB falls back to re-requesting the whole prefix.
  collection.createIndex((row) => row.rank, { indexType: BasicIndex });
  return collection;
}

export const discoverCollections = {
  movie: createDiscoverCollection("movie"),
  tv: createDiscoverCollection("tv"),
} as const;

export type DiscoverCollection = (typeof discoverCollections)[MediaType];

// ---------------------------------------------------------------------------
// Recommendations for a title
// ---------------------------------------------------------------------------

export type RecommendationRow = MediaResult & {
  /** `${source}|${media_type}:${id}` */
  key: string;
  /** The title these are recommended for, `${type}:${id}`. */
  source: string;
  rank: number;
};

export function recommendationSource(type: MediaType, id: number) {
  return `${type}:${id}`;
}

function parseSource(value: unknown): { type: MediaType; id: number } | null {
  if (typeof value !== "string") return null;
  const [type, rawId] = value.split(":");
  const id = Number(rawId);
  if ((type !== "movie" && type !== "tv") || !Number.isInteger(id) || id <= 0) return null;
  return { type, id };
}

export const recommendationsCollection = (() => {
  const collection = createCollection(
    appLifetime(queryCollectionOptions<RecommendationRow>({
      id: "tmdb-recommendations",
      queryKey: ["tmdb", "recommendations"],
      queryClient,
      syncMode: "on-demand",
      startSync: true,
      gcTime: SUBSET_GC_TIME,
      staleTime: FEED_STALE_TIME,
      retry: retryTransient,
      getKey: (row) => row.key,
      queryFn: async (ctx) => {
        const options = ctx.meta?.loadSubsetOptions;
        const { filters } = parseLoadSubsetOptions(options);
        const source = parseSource(eqValue(filters, "source"));
        // Never load "all recommendations": a subset must name its title.
        if (!source) return [];
        const sourceKey = recommendationSource(source.type, source.id);
        const ranked = await loadRankedPages(options, (page) =>
          fetchPageCached(tmdbQueryKeys.recommendationPages(sourceKey, page), (signal) =>
            fetchRecommendationsPage(source.type, source.id, { page }, signal),
          ),
        );
        return ranked.map(({ item, rank }) => ({
          ...item,
          source: sourceKey,
          rank,
          key: `${sourceKey}|${item.media_type}:${item.id}`,
        }));
      },
    })),
  );
  collection.createIndex((row) => row.rank, { indexType: BasicIndex });
  return collection;
})();

// ---------------------------------------------------------------------------
// Title details
// ---------------------------------------------------------------------------

/** One title's details, shared by the collection below and by ./prefetch. */
export function titleDetailsQueryOptions(type: MediaType, id: number) {
  return queryOptions({
    queryKey: tmdbQueryKeys.detailsResponse(type, id),
    queryFn: ({ signal }) => fetchDetails(type, id, signal),
    staleTime: DETAILS_STALE_TIME,
    gcTime: SUBSET_GC_TIME,
    retry: false,
  });
}

export type DetailsRow = MediaDetails & {
  /** `${media_type}:${id}` */
  key: string;
};

export const detailsCollection = createCollection(
  appLifetime(queryCollectionOptions<DetailsRow>({
    id: "tmdb-details",
    queryKey: ["tmdb", "details"],
    queryClient,
    syncMode: "on-demand",
    startSync: true,
    gcTime: SUBSET_GC_TIME,
    staleTime: DETAILS_STALE_TIME,
    retry: retryTransient,
    getKey: (row) => row.key,
    queryFn: async (ctx) => {
      const { filters } = parseLoadSubsetOptions(ctx.meta?.loadSubsetOptions);
      const type = eqValue(filters, "media_type");
      const id = Number(eqValue(filters, "id"));
      // Only single-title lookups are supported; anything else loads nothing.
      if ((type !== "movie" && type !== "tv") || !Number.isInteger(id) || id <= 0) return [];
      const details = await queryClient.fetchQuery(titleDetailsQueryOptions(type, id));
      return [{ ...details, media_type: type, key: `${type}:${id}` } as DetailsRow];
    },
  })),
);
