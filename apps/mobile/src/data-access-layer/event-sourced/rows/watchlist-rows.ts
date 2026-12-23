import type { MediaType } from "@cinq/tmdb";
import { generateEventId } from "event-sourced-collection";
import { getDisplayTitle, getReleaseDate, type MediaLike } from "@/types/unified-media";
import type { AppDb } from "../collection";

/**
 * The list everyone starts with. It always exists: it only gets a row once it
 * is renamed, so two phones never create it twice.
 */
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

function toWatchlistItem(media: MediaLike, listId: string): WatchlistItem {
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

/** Adds the title to the list, or takes it out if it is there. Resolves once it is on disk. */
export async function toggleInList({ db, media, listId }: { db: AppDb; media: MediaLike; listId: string }) {
  const items = db.collections.watchlist_items;
  const key = watchlistKey(media.media_type, media.id, listId);
  const change = items.has(key) ? items.delete(key) : items.insert(toWatchlistItem(media, listId));
  await change.when("settled");
}

/** Creates a list, with `media` as its first title if given. */
export async function createWatchlist({ db, name, media }: { db: AppDb; name: string; media?: MediaLike }) {
  const list: Watchlist = { id: generateEventId(), name, created_at: Date.now() };
  await db.collections.watchlists.insert(list).when("settled");
  if (media) await toggleInList({ db, media, listId: list.id });
  return list;
}

export async function renameWatchlist({ db, id, name }: { db: AppDb; id: string; name: string }) {
  const lists = db.collections.watchlists;
  const change = lists.has(id)
    ? lists.update(id, (list) => {
        list.name = name;
      })
    : lists.insert({ id, name, created_at: Date.now() });
  await change.when("settled");
}

/** Deletes the list and what is in it. The default list can't be deleted. */
export async function deleteWatchlist({ db, id }: { db: AppDb; id: string }) {
  if (id === DEFAULT_LIST_ID) throw new Error("The default list can't be deleted.");
  const { watchlists, watchlist_items } = db.collections;
  const keys = watchlist_items.toArray.filter((item) => item.list_id === id).map((item) => item.key);
  // Titles first: if the app stops halfway, what is left is a list you can delete again.
  if (keys.length > 0) await watchlist_items.delete(keys).when("settled");
  await watchlists.delete(id).when("settled");
}

export interface WatchlistData {
  lists: Watchlist[];
  items: WatchlistItem[];
}

/** Adds the lists and titles that aren't here yet. Never changes or removes existing ones. */
export async function mergeWatchlists({ db, incoming }: { db: AppDb; incoming: WatchlistData }) {
  const { watchlists, watchlist_items } = db.collections;
  const newLists = new Map<string, Watchlist>();
  for (const list of incoming.lists) if (!watchlists.has(list.id)) newLists.set(list.id, list);
  if (newLists.size > 0) await watchlists.insert([...newLists.values()]).when("settled");

  const missing = new Map<string, WatchlistItem>();
  for (const item of incoming.items) if (!watchlist_items.has(item.key)) missing.set(item.key, item);
  if (missing.size > 0) await watchlist_items.insert([...missing.values()]).when("settled");
  return { lists: newLists.size, added: missing.size, skipped: incoming.items.length - missing.size };
}
