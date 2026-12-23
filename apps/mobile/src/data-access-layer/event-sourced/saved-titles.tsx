import type { MediaType } from "@cinq/tmdb";
import { useLiveQuery } from "@tanstack/react-db";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useEventSourcedDb } from "./provider";

const SavedTitlesContext = createContext<ReadonlyMap<string, string[]>>(new Map());

const NONE: string[] = [];

/** One live query for every bookmark on screen, instead of one per poster. */
export function SavedTitlesProvider({ children }: { children: ReactNode }) {
  const db = useEventSourcedDb();
  const { data } = useLiveQuery({
    queryKey: ["watchlist-live", "saved-titles"],
    query: (q) =>
      q
        .from({ item: db.collections.watchlist_items })
        .select(({ item }) => ({ key: item.key, id: item.id, media_type: item.media_type, list_id: item.list_id })),
  });
  const saved = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const { id, media_type, list_id } of data) {
      const key = `${media_type}:${id}`;
      const lists = map.get(key);
      if (lists) lists.push(list_id);
      else map.set(key, [list_id]);
    }
    return map;
  }, [data]);
  return <SavedTitlesContext value={saved}>{children}</SavedTitlesContext>;
}

/** Ids of the lists this title is in. */
export function useSavedIn(type: MediaType, id: number): string[] {
  return useContext(SavedTitlesContext).get(`${type}:${id}`) ?? NONE;
}
