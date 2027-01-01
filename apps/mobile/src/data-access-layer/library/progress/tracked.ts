import type { MediaType } from "@cinq/tmdb";
import { savedTitle, type Library, type WatchedEpisode } from "../library";
import { isFinished } from "./following";
import { titleKey } from "./keys";

/** Reads for the Tracked tab. Where you are in a show is not here: a row asks that once it is on screen. */

interface Tracked {
  key: string;
  id: number;
  /** Null until TMDB has told it. */
  title: string | null;
  poster_path: string | null;
  /** The last time. 0 when Trakt doesn't know it. */
  watched_at: number;
}

export interface TrackedShow extends Tracked {
  media_type: "tv";
  /** The one watched last. */
  season: number;
  episode: number;
  /** How many were watched, without specials. */
  watched: number;
  is_finished: boolean;
}

export interface TrackedMovie extends Tracked {
  media_type: "movie";
  release_date: string | null;
}

export type TrackedTitle = TrackedShow | TrackedMovie;

/** By time, and by place in the show for what was marked in one tap. */
const isLater = (a: WatchedEpisode, b: WatchedEpisode) =>
  a.watched_at - b.watched_at || a.season - b.season || a.episode - b.episode;

const newestFirst = (a: Tracked, b: Tracked) => b.watched_at - a.watched_at || b.id - a.id;

function nameOf(library: Library, type: MediaType, id: number) {
  const key = titleKey(type, id);
  const known = library.titles.get(key) ?? savedTitle(library, type, id);
  return { key, id, title: known?.title ?? library.names.get(key) ?? null, poster_path: known?.poster_path ?? null };
}

/** Every show you watched something of, the last one first. */
export function readTrackedShows(library: Library): TrackedShow[] {
  return [...library.watchedEpisodes]
    .flatMap(([id, episodes]) => {
      const rows = [...episodes.values()];
      const [first] = rows;
      if (!first) return [];
      const { season, episode, watched_at } = rows.reduce((last, row) => (isLater(row, last) > 0 ? row : last), first);
      const watched = rows.filter((row) => row.season > 0).length;
      const status = library.titles.get(titleKey("tv", id))?.status;
      const is_finished = isFinished({ watched: rows, seasons: library.seasons.get(id) ?? [], status });
      return [{ ...nameOf(library, "tv", id), media_type: "tv" as const, season, episode, watched_at, watched, is_finished }];
    })
    .sort(newestFirst);
}

/** Every movie you watched, the last one first. */
export function readTrackedMovies(library: Library): TrackedMovie[] {
  return [...library.watchedMovies]
    .map(([id, watched_at]) => {
      const facts = library.titles.get(titleKey("movie", id));
      const release_date = facts?.first_date ?? savedTitle(library, "movie", id)?.release_date ?? null;
      return { ...nameOf(library, "movie", id), media_type: "movie" as const, release_date, watched_at };
    })
    .sort(newestFirst);
}
