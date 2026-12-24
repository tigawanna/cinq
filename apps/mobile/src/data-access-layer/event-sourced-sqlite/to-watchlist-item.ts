import { getDisplayTitle, getReleaseDate, type MediaLike } from "@/types/unified-media";
import { watchlistKey, type WatchlistItem } from "../event-sourced/rows/watchlist-rows";

/** A copy of the private function in `event-sourced/rows/watchlist-rows.ts`, until one of the two goes. */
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
