import { eq, useLiveQuery } from "@tanstack/react-db";
import { mutationOptions } from "@tanstack/react-query";
import { useMemo } from "react";
import type { MediaLike } from "@/types/unified-media";
import { exportWatchlists, importWatchlists } from "./backup/file";
import type { AppDb } from "./collection";
import { useEventSourcedDb } from "./provider";
import {
  createWatchlist,
  deleteWatchlist,
  renameWatchlist,
  summarizeLists,
  toggleInList,
} from "./rows/watchlist-rows";

// Explicit query keys: they skip hashing the query IR on every render.

/** Every list with its count and newest posters, the one added to most recently first. */
export function useWatchlists() {
  const db = useEventSourcedDb();
  const lists = useLiveQuery({
    queryKey: ["watchlist-live", "lists"],
    query: (q) => q.from({ list: db.collections.watchlists }),
  });
  const items = useLiveQuery({
    queryKey: ["watchlist-live", "all-items"],
    query: (q) =>
      q.from({ item: db.collections.watchlist_items }).orderBy(({ item }) => item.added_at, "desc"),
  });
  const summaries = useMemo(() => summarizeLists(lists.data, items.data), [lists.data, items.data]);
  return { lists: summaries, isLoading: lists.isLoading || items.isLoading };
}

/** The titles in one list, newest first. */
export function useWatchlistItems(listId: string) {
  const db = useEventSourcedDb();
  const { data, isLoading } = useLiveQuery({
    queryKey: ["watchlist-live", "items", listId],
    query: (q) =>
      q
        .from({ item: db.collections.watchlist_items })
        .where(({ item }) => eq(item.list_id, listId))
        .orderBy(({ item }) => item.added_at, "desc"),
  });
  return { items: data, isLoading };
}

// These only touch the device, so they must also run offline: by default React
// Query pauses mutations until there is a connection.
const onDevice = { networkMode: "always" } as const;

export function toggleInListMutation(db: AppDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { media: MediaLike; listId: string }) => toggleInList({ db, ...input }),
  });
}

export function createWatchlistMutation(db: AppDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { name: string; media?: MediaLike }) => createWatchlist({ db, ...input }),
  });
}

export function renameWatchlistMutation(db: AppDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { id: string; name: string }) => renameWatchlist({ db, ...input }),
  });
}

export function deleteWatchlistMutation(db: AppDb) {
  return mutationOptions({ ...onDevice, mutationFn: (id: string) => deleteWatchlist({ db, id }) });
}

export function exportWatchlistsMutation(db: AppDb) {
  return mutationOptions({ ...onDevice, mutationFn: () => exportWatchlists(db) });
}

export function importWatchlistsMutation(db: AppDb) {
  return mutationOptions({ ...onDevice, mutationFn: () => importWatchlists(db) });
}
