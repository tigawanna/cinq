import { eq, useLiveQuery } from "@tanstack/react-db";
import { useMemo } from "react";
import { useEventSourcedDb } from "./provider";
import { summarizeLists } from "./rows/watchlist-rows";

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
