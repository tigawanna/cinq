import type { MediaType } from "@cinq/tmdb";
import type { LibraryData, TitleName } from "./backup/format";
import type { Reader } from "./database/database";
import type { CatalogueSeason, CatalogueTitle, EpisodeRow, ItemRow, ListRow, MovieRow, MutedRow } from "./database/tables";
import { DEFAULT_LIST_NAME, watchlistKey, type Watchlist, type WatchlistItem } from "./lists";
import { episodeKey, titleKey } from "./progress/keys";
import { isOnlyAName } from "./progress/tracked-rows";

export type WatchedEpisode = LibraryData["watched_episodes"][number];

/** What the others see of a shared list. */
export interface ListSharing {
  visibility: Exclude<ListRow["visibility"], "private">;
  /** Whether they see what you have watched. */
  show_status: boolean;
}

/** Everything on the phone, in the shape the app reads. Each part is made from the rows of its own table. */
export interface Library {
  /** Without the default list, until something is put in it. */
  lists: Watchlist[];
  /** Newest first. */
  items: WatchlistItem[];
  /** Who else can see a list, by its id. Only the lists that friends can see are in it. */
  sharing: ReadonlyMap<string, ListSharing>;
  /** What the lists say about a title, by `titleKey`. Your other phones may have watched more than this one knows. */
  listStatus: ReadonlyMap<string, { status: "watching" | "watched"; status_at: number }>;
  /** Per show, by `episodeKey`. */
  watchedEpisodes: ReadonlyMap<number, ReadonlyMap<string, WatchedEpisode>>;
  /** When each movie was watched. */
  watchedMovies: ReadonlyMap<number, number>;
  /** By `titleKey`. */
  muted: ReadonlyMap<string, LibraryData["muted_titles"][number]>;
  /** What something is called that TMDB wasn't asked about yet, by `titleKey`. */
  names: ReadonlyMap<string, string>;
  /** What TMDB says, by `titleKey`. */
  titles: ReadonlyMap<string, CatalogueTitle>;
  /** The seasons of each show in order, so specials first. */
  seasons: ReadonlyMap<number, CatalogueSeason[]>;
}

// The rows of a collection also have fields of TanStack DB, such as `$key`. So these pick what they need.

export const toLists = (rows: readonly ListRow[]): Library["lists"] =>
  rows.map(({ id, name, created_at }) => ({ id, name: name ?? DEFAULT_LIST_NAME, created_at }));

export const toSharing = (rows: readonly ListRow[]): Library["sharing"] =>
  new Map(rows.flatMap(({ id, visibility, show_status }) => (visibility === "private" ? [] : [[id, { visibility, show_status }]])));

export const toItems = (rows: readonly ItemRow[]): Library["items"] =>
  rows
    .map(({ list_id, media_type, tmdb_id: id, title, poster_path, backdrop_path, release_date, vote_average, added_at }) => {
      const facts = { title, poster_path, backdrop_path, release_date, vote_average };
      return { key: watchlistKey(media_type, id, list_id), list_id, id, media_type, ...facts, added_at };
    })
    .sort((a, b) => b.added_at - a.added_at);

export function toListStatus(rows: readonly ItemRow[]): Library["listStatus"] {
  const statuses = new Map<string, { status: "watching" | "watched"; status_at: number }>();
  for (const { media_type, tmdb_id, status, status_at } of rows) {
    const key = titleKey(media_type, tmdb_id);
    // In several lists: the one that knows most.
    if (status !== null && statuses.get(key)?.status !== "watched") statuses.set(key, { status, status_at: status_at ?? 0 });
  }
  return statuses;
}

export function toWatchedEpisodes(rows: readonly EpisodeRow[]): Library["watchedEpisodes"] {
  const shows = new Map<number, Map<string, WatchedEpisode>>();
  for (const { show_id, season, episode, watched_at, trakt } of rows) {
    if (trakt === "removed") continue;
    const show = shows.get(show_id) ?? new Map<string, WatchedEpisode>();
    show.set(episodeKey(show_id, season, episode), { show_id, season, episode, watched_at });
    shows.set(show_id, show);
  }
  return shows;
}

export const toWatchedMovies = (rows: readonly MovieRow[]): Library["watchedMovies"] =>
  new Map(rows.filter((row) => row.trakt !== "removed").map((row) => [row.tmdb_id, row.watched_at]));

export const toMuted = (rows: readonly MutedRow[]): Library["muted"] =>
  new Map(rows.map(({ tmdb_id: id, media_type, muted_at }) => [titleKey(media_type, id), { id, media_type, muted_at }]));

export const toTitles = (rows: readonly CatalogueTitle[]): Library["titles"] =>
  new Map(rows.filter((row) => !isOnlyAName(row)).map((row) => [titleKey(row.media_type, row.tmdb_id), row]));

export const toNames = (rows: readonly CatalogueTitle[]): Library["names"] =>
  new Map(rows.filter(isOnlyAName).map((row) => [titleKey(row.media_type, row.tmdb_id), row.title]));

export function toSeasons(rows: readonly CatalogueSeason[]): Library["seasons"] {
  const shows = new Map<number, CatalogueSeason[]>();
  for (const row of [...rows].sort((a, b) => a.season - b.season)) {
    const seasons = shows.get(row.show_id);
    if (seasons) seasons.push(row);
    else shows.set(row.show_id, [row]);
  }
  return shows;
}

/** Everything at once, outside React. Screens get it from `useLibrary`. */
export async function readLibrary(db: Reader): Promise<Library> {
  const [lists, items, episodes, movies, muted, titles, seasons] = await Promise.all([
    db.rows("lists"),
    db.rows("list_items"),
    db.rows("watched_episodes"),
    db.rows("watched_movies"),
    db.rows("muted_titles"),
    db.rows("catalogue_titles"),
    db.rows("catalogue_seasons"),
  ]);
  return {
    lists: toLists(lists),
    sharing: toSharing(lists),
    items: toItems(items),
    listStatus: toListStatus(items),
    watchedEpisodes: toWatchedEpisodes(episodes),
    watchedMovies: toWatchedMovies(movies),
    muted: toMuted(muted),
    names: toNames(titles),
    titles: toTitles(titles),
    seasons: toSeasons(seasons),
  };
}

/** What the user did, for the export file. */
export const toLibraryData = (library: Library): LibraryData => ({
  lists: library.lists,
  items: library.items,
  watched_episodes: [...library.watchedEpisodes.values()].flatMap((show) => [...show.values()]),
  watched_movies: [...library.watchedMovies].map(([id, watched_at]) => ({ id, watched_at })),
  muted_titles: [...library.muted.values()],
  names: namesOf(library),
});

/** The names of what was watched and is in no list. */
function namesOf({ items, names, titles, watchedEpisodes, watchedMovies }: Library): TitleName[] {
  const saved = new Set(items.map((item) => titleKey(item.media_type, item.id)));
  const name = (media_type: MediaType) => (id: number) => {
    const key = titleKey(media_type, id);
    const title = titles.get(key)?.title ?? names.get(key);
    return title && !saved.has(key) ? [{ id, media_type, title }] : [];
  };
  return [...[...watchedEpisodes.keys()].flatMap(name("tv")), ...[...watchedMovies.keys()].flatMap(name("movie"))];
}

/** On this phone, or on another one that said so in a list. */
export const isMovieWatched = ({ listStatus, watchedMovies }: Library, id: number) =>
  watchedMovies.has(id) || listStatus.get(titleKey("movie", id))?.status === "watched";

/** The copy of a title in one of the lists, if it is in any. */
export const savedTitle = ({ items }: Library, type: MediaType, id: number) =>
  items.find((item) => item.id === id && item.media_type === type);
