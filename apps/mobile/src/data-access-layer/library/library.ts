import { app, type CatalogueSeason, type CatalogueTitle } from "@cinq/db/jazz";
import type { MediaType } from "@cinq/tmdb";
import type { Db } from "jazz-tools";
import type { LibraryData } from "./backup/format";
import type { LibraryDb } from "./jazz";
import { DEFAULT_LIST_NAME, watchlistKey, type Watchlist, type WatchlistItem } from "./lists";
import { episodeKey, titleKey } from "./progress/keys";

export type WatchedEpisode = LibraryData["watched_episodes"][number];

/**
 * Everything in Jazz, in the shape the app reads. `useAll` gives the rows in React and `db.all`
 * everywhere else.
 *
 * Two phones can add the same thing while they are apart, and then there are two rows for it. So
 * rows are told apart by what they are about, here and when they are removed.
 */
export interface Library {
  /** Without the default list, until something is put in it. */
  lists: Watchlist[];
  /** Newest first. */
  items: WatchlistItem[];
  /** Per show, by `episodeKey`. */
  watchedEpisodes: ReadonlyMap<number, ReadonlyMap<string, WatchedEpisode>>;
  /** When each movie was watched. */
  watchedMovies: ReadonlyMap<number, number>;
  /** By `titleKey`. */
  muted: ReadonlyMap<string, LibraryData["muted_titles"][number]>;
  /** What TMDB says, by `titleKey`. */
  titles: ReadonlyMap<string, CatalogueTitle>;
  /** The seasons of each show in order, so specials first. */
  seasons: ReadonlyMap<number, CatalogueSeason[]>;
}

/** Reads inside and outside a transaction. */
export type Reader = Pick<Db, "all">;

/** Your own lists with their titles. Without the account, public lists of others would be in here too. */
export const ownLists = (account: string) =>
  app.watchlists.where({ "$createdBy.account": account }).include({ items: app.watchlist_items });

export type RowsOf<Query> = Query extends { _rowType: infer Row } ? readonly Row[] : never;

export function toListsAndItems(rows: RowsOf<ReturnType<typeof ownLists>>): Pick<Library, "lists" | "items"> {
  const lists = new Map<string, Watchlist>();
  const items = new Map<string, WatchlistItem>();
  for (const { key: list_id, name, created_at, items: titles } of rows) {
    // Only the default list can be without a name. Another phone may have given it one.
    if (name !== null || !lists.has(list_id)) {
      lists.set(list_id, { id: list_id, name: name ?? DEFAULT_LIST_NAME, created_at: created_at.getTime() });
    }
    for (const row of titles) {
      const { tmdb_id: id, media_type, title, poster_path, backdrop_path, release_date, vote_average } = row;
      const key = watchlistKey(media_type, id, list_id);
      const facts = { title, poster_path, backdrop_path, release_date, vote_average };
      items.set(key, { key, list_id, id, media_type, ...facts, added_at: row.added_at.getTime() });
    }
  }
  return { lists: [...lists.values()], items: [...items.values()].sort((a, b) => b.added_at - a.added_at) };
}

/** `old` are the rows of older versions that haven't been moved yet, see `progress/old-episodes.ts`. */
export function toWatchedEpisodes(
  rows: RowsOf<typeof app.watched_seasons>,
  old: RowsOf<typeof app.watched_episodes>,
): Library["watchedEpisodes"] {
  const shows = new Map<number, Map<string, WatchedEpisode>>();
  const add = (row: WatchedEpisode) => {
    const show = shows.get(row.show_id) ?? new Map<string, WatchedEpisode>();
    const key = episodeKey(row.show_id, row.season, row.episode);
    // In two rows: the last time counts, as in `readMarks`.
    if (row.watched_at >= (show.get(key)?.watched_at ?? 0)) show.set(key, row);
    shows.set(row.show_id, show);
  };
  for (const { show_id, season, episodes, watched_at } of rows) {
    episodes.forEach((episode, index) => add({ show_id, season, episode, watched_at: watched_at[index]?.getTime() ?? 0 }));
  }
  for (const { show_id, season, episode, watched_at, trakt } of old) {
    if (trakt !== "removed") add({ show_id, season, episode, watched_at: watched_at.getTime() });
  }
  return shows;
}

export const toWatchedMovies = (rows: RowsOf<typeof app.watched_movies>): Library["watchedMovies"] =>
  new Map(rows.filter((row) => row.trakt !== "removed").map((row) => [row.tmdb_id, row.watched_at.getTime()]));

export const toMuted = (rows: RowsOf<typeof app.muted_titles>): Library["muted"] =>
  new Map(
    rows.map(({ tmdb_id: id, media_type, muted_at }) => [
      titleKey(media_type, id),
      { id, media_type, muted_at: muted_at.getTime() },
    ]),
  );

export function toTitles(rows: readonly CatalogueTitle[]): Library["titles"] {
  const newestLast = [...rows].sort((a, b) => a.refreshed_at.getTime() - b.refreshed_at.getTime());
  return new Map(newestLast.map((row) => [titleKey(row.media_type, row.tmdb_id), row]));
}

export function toSeasons(rows: readonly CatalogueSeason[]): Library["seasons"] {
  const shows = new Map<number, CatalogueSeason[]>();
  // Of two rows for one season, the one with episodes.
  const inOrder = [...rows].sort((a, b) => a.season - b.season || Number(b.is_loaded) - Number(a.is_loaded));
  for (const row of inOrder) {
    const seasons = shows.get(row.show_id);
    if (!seasons) shows.set(row.show_id, [row]);
    else if (seasons.at(-1)?.season !== row.season) seasons.push(row);
  }
  return shows;
}

/** Everything at once, outside React. Screens get it from `useLibrary`. */
export async function readLibrary({ db, account }: LibraryDb): Promise<Library> {
  const [lists, watchedSeasons, oldEpisodes, movies, muted, titles, seasons] = await Promise.all([
    db.all(ownLists(account)),
    db.all(app.watched_seasons),
    db.all(app.watched_episodes),
    db.all(app.watched_movies),
    db.all(app.muted_titles),
    db.all(app.catalogue_titles),
    db.all(app.catalogue_seasons),
  ]);
  return {
    ...toListsAndItems(lists),
    watchedEpisodes: toWatchedEpisodes(watchedSeasons, oldEpisodes),
    watchedMovies: toWatchedMovies(movies),
    muted: toMuted(muted),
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
});

/** The copy of a title in one of the lists, if it is in any. */
export const savedTitle = ({ items }: Library, type: MediaType, id: number) =>
  items.find((item) => item.id === id && item.media_type === type);
