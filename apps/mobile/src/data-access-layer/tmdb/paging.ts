/**
 * Maps TanStack DB subset requests (where / cursor / offset / limit on the
 * synthetic `rank` column) onto TMDB's fixed 20-row pages.
 *
 * Pure module (no React Native imports) so it can be exercised in Node.
 */
import type { LoadSubsetOptions } from "@tanstack/db";
import { extractSimpleComparisons, parseLoadSubsetOptions } from "@tanstack/query-db-collection";
import type { MediaSummary, PagedResponse } from "./types";

/** TMDB pages are always 20 rows. Ranks are derived from it. */
export const TMDB_PAGE_SIZE = 20;

/**
 * Upper bound on API pages one subset load may fetch. The live query normally
 * asks for one page window (pageSize + 1 peek row), which spans at most two
 * pages. A request with no bound (a full-source read) is clamped to this.
 */
const MAX_PAGES_PER_LOAD = 3;

/** TMDB refuses `page` above 500. */
export const TMDB_MAX_PAGE = 500;

/**
 * The [start, end] rank window a subset asks for (inclusive, 0-based).
 *
 * Bounds come from comparisons on `rank` in `where` and in the cursor's
 * `whereFrom` (e.g. `rank > 39` when loading the next page); `offset` is
 * used when there is no cursor. `end` is undefined when nothing bounds it.
 */
export function rankWindow(options: LoadSubsetOptions | undefined): { start: number; end?: number } {
  const { filters, limit } = parseLoadSubsetOptions(options);
  const comparisons = [
    ...filters,
    ...extractSimpleComparisons(options?.cursor?.whereFrom),
  ].filter((c) => c.field.length === 1 && c.field[0] === "rank" && typeof c.value === "number");

  let start: number | undefined;
  let end: number | undefined;
  for (const { operator, value } of comparisons) {
    const v = value as number;
    if (operator === "gt") start = Math.max(start ?? 0, Math.floor(v) + 1);
    if (operator === "gte" || operator === "eq") start = Math.max(start ?? 0, Math.ceil(v));
    if (operator === "lt") end = Math.min(end ?? Infinity, Math.ceil(v) - 1);
    if (operator === "lte" || operator === "eq") end = Math.min(end ?? Infinity, Math.floor(v));
  }
  if (start === undefined) start = options?.cursor ? 0 : (options?.offset ?? 0);
  if (limit !== undefined && limit > 0) {
    end = Math.min(end ?? Infinity, start + limit - 1);
  }
  return { start, end };
}

/** Fetches the API pages covering a rank window and ranks their rows. */
export async function loadRankedPages<T extends MediaSummary>(
  options: LoadSubsetOptions | undefined,
  fetchPage: (page: number) => Promise<PagedResponse<T>>,
): Promise<{ item: T; rank: number }[]> {
  const { start, end } = rankWindow(options);
  const firstPage = Math.floor(start / TMDB_PAGE_SIZE) + 1;
  if (firstPage > TMDB_MAX_PAGE) return [];
  const boundedLastPage =
    end === undefined ? Infinity : Math.floor(Math.max(end, start) / TMDB_PAGE_SIZE) + 1;
  let lastPage = Math.min(boundedLastPage, firstPage + MAX_PAGES_PER_LOAD - 1, TMDB_MAX_PAGE);

  const first = await fetchPage(firstPage);
  lastPage = Math.min(lastPage, Math.max(first.total_pages, 1));
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, lastPage - firstPage) }, (_, i) => fetchPage(firstPage + i + 1)),
  );

  const ranked: { item: T; rank: number }[] = [];
  [first, ...rest].forEach((response, pageIndex) => {
    const pageOffset = (firstPage + pageIndex - 1) * TMDB_PAGE_SIZE;
    response.results.forEach((item, i) => {
      const rank = pageOffset + i;
      if (rank >= start && (end === undefined || rank <= end)) ranked.push({ item, rank });
    });
  });
  return ranked;
}

