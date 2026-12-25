import type { MediaType } from "@cinq/tmdb";
import { getDisplayTitle, getReleaseDate, type MediaLike } from "@/types/unified-media";

/** The list everyone starts with. It is always shown, also before it has a row. */
export const DEFAULT_LIST_ID = "watchlist";
const DEFAULT_LIST_NAME = "Watchlist";

export const MAX_LIST_NAME = 60;

/** A named list. Its titles are the `WatchlistItem`s with its id. */
export interface Watchlist {
  id: string;
  name: string;
  /** Milliseconds since epoch. */
  created_at: number;
}

/** A title in a list, with enough TMDB fields to draw its card offline. */
export interface WatchlistItem {
  /** `${list_id}/${media_type}:${id}`: the same title in the same list on every device. */
  key: string;
  list_id: string;
  id: number;
  media_type: MediaType;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  vote_average: number | null;
  /** Milliseconds since epoch. */
  added_at: number;
}

/** A list with what its card shows. */
export interface WatchlistSummary extends Watchlist {
  count: number;
  /** Null while the list is empty. */
  last_added_at: number | null;
  /** The newest three, newest first. */
  posters: (string | null)[];
}

export function watchlistKey(type: MediaType, id: number, listId: string) {
  return `${listId}/${type}:${id}`;
}

export function toWatchlistItem(media: MediaLike, listId: string): WatchlistItem {
  return {
    key: watchlistKey(media.media_type, media.id, listId),
    list_id: listId,
    id: media.id,
    media_type: media.media_type,
    title: getDisplayTitle(media),
    poster_path: media.poster_path ?? null,
    backdrop_path: media.backdrop_path ?? null,
    release_date: getReleaseDate(media) ?? null,
    vote_average: media.vote_average ?? null,
    added_at: Date.now(),
  };
}

/** Every list, the one added to most recently first. `items` must be newest first. */
export function summarizeLists(lists: Watchlist[], items: WatchlistItem[]): WatchlistSummary[] {
  const summaries = new Map<string, WatchlistSummary>();
  const start = (list: Watchlist) =>
    summaries.set(list.id, { ...list, count: 0, last_added_at: null, posters: [] });

  start({ id: DEFAULT_LIST_ID, name: DEFAULT_LIST_NAME, created_at: 0 });
  lists.forEach(start);
  for (const item of items) {
    const summary = summaries.get(item.list_id);
    if (!summary) continue;
    summary.count += 1;
    summary.last_added_at ??= item.added_at;
    if (summary.posters.length < 3) summary.posters.push(item.poster_path);
  }
  const recency = (list: WatchlistSummary) => list.last_added_at ?? list.created_at;
  return [...summaries.values()].sort((a, b) => recency(b) - recency(a));
}

export interface WatchlistData {
  lists: Watchlist[];
  items: WatchlistItem[];
}
