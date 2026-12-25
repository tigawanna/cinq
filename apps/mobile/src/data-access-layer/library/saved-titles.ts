import type { MediaType } from "@cinq/tmdb";
import { createContext, useContext } from "react";
import type { WatchlistItem } from "./lists";

/** Which lists hold each title. Its own context, so that posters only render again when lists change. */
export const SavedTitlesContext = createContext<ReadonlyMap<string, string[]>>(new Map());

const NONE: string[] = [];

/** Maps "movie:123" to the ids of the lists holding that title. */
export function groupByTitle(items: Iterable<Pick<WatchlistItem, "id" | "media_type" | "list_id">>) {
  const map = new Map<string, string[]>();
  for (const { id, media_type, list_id } of items) {
    const key = `${media_type}:${id}`;
    const lists = map.get(key);
    if (lists) lists.push(list_id);
    else map.set(key, [list_id]);
  }
  return map;
}

/** Ids of the lists this title is in. */
export function useSavedIn(type: MediaType, id: number): string[] {
  return useContext(SavedTitlesContext).get(`${type}:${id}`) ?? NONE;
}
