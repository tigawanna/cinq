import type { MediaType } from "@cinq/tmdb";
import { eq, useLiveQuery } from "@tanstack/react-db";
import { mutationOptions } from "@tanstack/react-query";
import type { MediaLike } from "@/types/unified-media";
import { exportWatchlist, importWatchlist } from "./backup/file";
import type { AppDb } from "./collection";
import { useEventSourcedDb } from "./provider";
import { DEFAULT_LIST_ID, toggleWatchlist, watchlistKey } from "./rows/watchlist-rows";

/** Saved titles, newest first. */
export function useWatchlist() {
  const db = useEventSourcedDb();
  const { data, isLoading } = useLiveQuery({
    query: (q) =>
      q
        .from({ item: db.collections.watchlist_items })
        .where(({ item }) => eq(item.list_id, DEFAULT_LIST_ID))
        .orderBy(({ item }) => item.added_at, "desc"),
  });
  return { items: data, isLoading };
}

export function useIsInWatchlist({ type, id }: { type: MediaType; id: number }): boolean {
  const db = useEventSourcedDb();
  const key = watchlistKey(type, id);
  const { data } = useLiveQuery({
    query: (q) =>
      q
        .from({ item: db.collections.watchlist_items })
        .where(({ item }) => eq(item.key, key))
        .select(({ item }) => ({ key: item.key })),
  });
  return data.length > 0;
}

// These only touch the device, so they must also run offline: by default React
// Query pauses mutations until there is a connection.
const onDevice = { networkMode: "always" } as const;

export function toggleWatchlistMutation(db: AppDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (media: MediaLike) => toggleWatchlist({ db, media }),
  });
}

export function exportWatchlistMutation(db: AppDb) {
  return mutationOptions({ ...onDevice, mutationFn: () => exportWatchlist(db) });
}

export function importWatchlistMutation(db: AppDb) {
  return mutationOptions({ ...onDevice, mutationFn: () => importWatchlist(db) });
}
