import type { MediaType } from "@cinq/tmdb";
import { getDisplayTitle, getReleaseDate, type MediaLike } from "@/types/unified-media";
import type { AppDb } from "../collection";

/** The one list there is today. Named lists only need new ids, not a migration. */
export const DEFAULT_LIST_ID = "watchlist";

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

export function watchlistKey(type: MediaType, id: number, listId = DEFAULT_LIST_ID) {
  return `${listId}/${type}:${id}`;
}

function toWatchlistItem(media: MediaLike): WatchlistItem {
  return {
    key: watchlistKey(media.media_type, media.id),
    list_id: DEFAULT_LIST_ID,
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

/** Saves the title, or removes it if it is already saved. Resolves once it is on disk. */
export async function toggleWatchlist({ db, media }: { db: AppDb; media: MediaLike }) {
  const items = db.collections.watchlist_items;
  const key = watchlistKey(media.media_type, media.id);
  const change = items.has(key) ? items.delete(key) : items.insert(toWatchlistItem(media));
  await change.when("settled");
}

/** Adds the titles that aren't saved yet. Never changes or removes existing ones. */
export async function mergeIntoWatchlist({ db, incoming }: { db: AppDb; incoming: WatchlistItem[] }) {
  const items = db.collections.watchlist_items;
  const missing = new Map<string, WatchlistItem>();
  for (const item of incoming) if (!items.has(item.key)) missing.set(item.key, item);
  if (missing.size > 0) await items.insert([...missing.values()]).when("settled");
  return { added: missing.size, skipped: incoming.length - missing.size };
}
