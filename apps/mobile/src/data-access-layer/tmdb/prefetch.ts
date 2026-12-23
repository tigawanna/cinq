import type { MediaType } from "@cinq/tmdb";
import type { ListViewToken } from "react-native";
import { queryClient } from "@/lib/tanstack/query/queryclient";
import { useDataSource } from "@/store/data-source-store";
import { titleDetailsQueryOptions } from "./collections";

type Title = { id: number; media_type: MediaType };

const MAX_AT_ONCE = 2;
let waiting: Title[] = [];
let running = 0;

/** Loads a title's details ahead of time. Does nothing if they are cached or on their way. */
export function prefetchTitle({ media_type, id }: Title) {
  const { source, tmdbKey } = useDataSource.getState();
  if (source === "device" && !tmdbKey) return Promise.resolve();
  // Never throws; if it fails, the detail screen asks again and shows the error.
  return queryClient.prefetchQuery(titleDetailsQueryOptions(media_type, id));
}

function runWaiting() {
  while (running < MAX_AT_ONCE) {
    const next = waiting.shift();
    if (!next) return;
    running += 1;
    void prefetchTitle(next).finally(() => {
      running -= 1;
      runWaiting();
    });
  }
}

function onViewableItemsChanged({ viewableItems }: { viewableItems: ListViewToken[] }) {
  // The Cinq server limits requests per user, so there only a touch prefetches.
  if (useDataSource.getState().source === "server") return;
  // Replaces the queue: titles already scrolled past aren't worth loading.
  waiting = viewableItems.map(({ item }: { item: Title }) => ({ id: item.id, media_type: item.media_type }));
  runWaiting();
}

/**
 * Spread onto a FlatList of titles: loads the details (text only, no images) of
 * the ones that stay on screen for a moment. Constant, as FlatList requires.
 */
export const prefetchVisibleTitles = {
  onViewableItemsChanged,
  viewabilityConfig: { itemVisiblePercentThreshold: 60, minimumViewTime: 700 },
};
