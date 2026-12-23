import type { MediaResult, MediaType, SearchResponse } from "@cinq/tmdb";
import type { InfiniteData } from "@tanstack/react-query";
import { queryClient } from "@/lib/tanstack/query/queryclient";
import { discoverCollections, recommendationsCollection } from "./collections";

/**
 * What the app already knows about a title from a list it is in, so the detail
 * screen has something to show before its own request is back.
 *
 * Reads rows that are in memory and never fetches. A live query can't do this:
 * these collections are on-demand, so asking one for an id would send a request
 * for a discover page. Finding nothing is normal (a deep link, for example).
 */
export function findTitlePreview(type: MediaType, id: number): MediaResult | undefined {
  const matches = (row: Pick<MediaResult, "id" | "media_type">) =>
    row.id === id && (row.media_type ?? type) === type;

  for (const rows of [discoverCollections[type].values(), recommendationsCollection.values()]) {
    for (const row of rows) if (matches(row)) return row;
  }
  const searches = queryClient.getQueriesData<InfiniteData<SearchResponse>>({
    queryKey: ["tmdb", "search"],
  });
  for (const [, data] of searches) {
    for (const page of data?.pages ?? []) {
      const found = page.results.find(matches);
      if (found) return { ...found, media_type: type } as MediaResult;
    }
  }
  return undefined;
}
