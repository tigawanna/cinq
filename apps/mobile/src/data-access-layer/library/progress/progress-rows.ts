import type { MediaType } from "@cinq/tmdb";
import { addDays, daysBetween, localToday } from "@/lib/calendar-date";
import type { CatalogueSeason, CatalogueTitle } from "../database/tables";
import { isMovieWatched, type Library } from "../library";
import { isInTheMiddle } from "./following";
import { episodeKey, titleKey } from "./keys";

/**
 * Reads for the lists, the calendar and a title's page. `today` is the date on this
 * phone (`localToday`). An episode is out when its date is today or earlier, and an
 * episode without a date is not out.
 */

/** How long a movie counts as being in theatres. TMDB doesn't say when it leaves. */
export const DAYS_IN_THEATRES = 60;

/** How long a season can go without a new episode and still count as running. */
const LONGEST_BREAK = 60;

interface SavedTitle {
  id: number;
  title: string;
  poster_path: string | null;
  release_date: string | null;
  added_at: number;
}

/** Every saved title of one kind once, as it was last added. In one list, or in all of them. */
function savedTitles({ items }: Library, type: MediaType, listId?: string): SavedTitle[] {
  const titles = new Map<number, SavedTitle>();
  // Newest first, so the first one is the last one added.
  for (const item of items) {
    if (item.media_type !== type || (listId !== undefined && item.list_id !== listId)) continue;
    if (!titles.has(item.id)) titles.set(item.id, item);
  }
  return [...titles.values()];
}

/** Shows in none of your lists that you are in the middle of. Not those with their alerts off: you are done with them. */
export function followedShows(library: Library): SavedTitle[] {
  const saved = new Set(savedTitles(library, "tv").map((show) => show.id));
  return [...library.watchedEpisodes].flatMap(([id, episodes]) => {
    const key = titleKey("tv", id);
    const facts = library.titles.get(key);
    if (!facts || saved.has(id) || library.muted.has(key)) return [];
    const watched = [...episodes.values()];
    if (!isInTheMiddle({ watched, seasons: library.seasons.get(id) ?? [], status: facts.status })) return [];
    const added_at = watched.reduce((first, row) => Math.min(first, row.watched_at), Infinity);
    return [{ id, title: facts.title, poster_path: facts.poster_path, release_date: facts.first_date, added_at }];
  });
}

/** What the calendar is about: shows in your lists, and those you are in the middle of. */
const calendarShows = (library: Library) => [...savedTitles(library, "tv"), ...followedShows(library)];

const compare = <T extends string | number>(a: T, b: T) => (a < b ? -1 : a > b ? 1 : 0);

/** Whether a date is there and today or earlier. */
const isOut = (date: string | null, today: string) => date !== null && date <= today;

const canHaveEpisodes = ({ season, episode_count }: CatalogueSeason) => season > 0 && episode_count > 0;

/** Seasons with episodes that are not on this phone. Specials load when someone opens them. */
export const missingSeasons = (seasons: readonly CatalogueSeason[]) =>
  seasons.filter((season) => canHaveEpisodes(season) && !season.is_loaded);

/* ---------- shows ---------- */

export type ShowState =
  /** An episode is out that you haven't watched. */
  | "ready"
  /** You are up to date and the next episode has a date. */
  | "upcoming"
  /** You are up to date and nothing is planned. */
  | "waiting"
  /** You watched all of it and no more will come. */
  | "finished"
  /** Its episodes are not on this phone yet. */
  | "loading";

export interface ShowProgress {
  id: number;
  title: string;
  poster_path: string | null;
  state: ShowState;
  /** Episodes that are out, without specials, and how many of those you watched. */
  aired: number;
  watched: number;
  /** The next one to watch. */
  season: number | null;
  episode: number | null;
  episode_name: string | null;
  air_date: string | null;
  /** The last unwatched episode with the same date: a whole season can come out in one day. */
  last_episode_that_day: number | null;
}

/** You have seen all of it, and there is nothing to wait for. */
export const isDone = ({ state, episode, watched }: ShowProgress) =>
  state === "finished" || (state === "waiting" && episode === null && watched > 0);

const STATE_ORDER: Record<ShowState, number> = { ready: 0, upcoming: 1, loading: 2, waiting: 3, finished: 4 };

function showState(next: EpisodeRow | undefined, facts: CatalogueTitle | undefined, isLoaded: boolean, today: string): ShowState {
  if (next && isOut(next.air_date, today)) return "ready";
  if (!isLoaded) return "loading";
  if (next) return next.air_date === null ? "waiting" : "upcoming";
  return facts?.status === "Ended" || facts?.status === "Canceled" ? "finished" : "waiting";
}

function showProgress(library: Library, { id, title, poster_path }: SavedTitle, today: string): ShowProgress {
  const facts = library.titles.get(titleKey("tv", id));
  // Another phone watched all there was at that time. Which episodes it ticked isn't in the lists.
  const inList = library.listStatus.get(titleKey("tv", id));
  const seenUntil = inList?.status === "watched" ? localToday(new Date(inList.status_at)) : null;
  const episodes = readEpisodes(library, id)
    .filter((row) => row.season > 0)
    .map((row) => ({ ...row, is_watched: row.is_watched || (seenUntil !== null && isOut(row.air_date, seenUntil)) }));
  const aired = episodes.filter((row) => isOut(row.air_date, today));
  const unwatched = episodes.filter((row) => !row.is_watched);
  // What is out first, then what has a date, then the rest.
  const next =
    unwatched.find((row) => isOut(row.air_date, today)) ??
    unwatched.find((row) => row.air_date !== null) ??
    unwatched[0];
  const isLoaded = facts !== undefined && missingSeasons(library.seasons.get(id) ?? []).length === 0;
  const sameDay = unwatched.filter(
    (row) => next !== undefined && next.air_date !== null && row.season === next.season && row.air_date === next.air_date,
  );
  return {
    id,
    title,
    poster_path,
    state: showState(next, facts, isLoaded, today),
    aired: aired.length,
    watched: aired.filter((row) => row.is_watched).length,
    season: next?.season ?? null,
    episode: next?.episode ?? null,
    episode_name: next?.name ?? null,
    air_date: next?.air_date ?? null,
    last_episode_that_day: sameDay.at(-1)?.episode ?? null,
  };
}

/** Every saved show with where you are in it: ready ones first, then by date. */
export function readShowProgress(library: Library, today: string, listId?: string): ShowProgress[] {
  const shows = savedTitles(library, "tv", listId).map((saved) => {
    const progress = showProgress(library, saved, today);
    const watched = [...(library.watchedEpisodes.get(saved.id)?.values() ?? [])].map((row) => row.watched_at);
    // The show you watched, saved or got a new episode of most recently.
    const recency = [saved.added_at, ...watched, progress.air_date === null ? 0 : Date.parse(progress.air_date)];
    return { progress, recency: recency.reduce((latest, time) => Math.max(latest, time)) };
  });
  const day = ({ state, air_date }: ShowProgress) => (state === "upcoming" ? (air_date ?? "") : "");
  return shows
    .sort(
      (a, b) =>
        STATE_ORDER[a.progress.state] - STATE_ORDER[b.progress.state] ||
        compare(day(a.progress), day(b.progress)) ||
        b.recency - a.recency,
    )
    .map((show) => show.progress);
}

/** One show, saved or not, once its details were opened. */
export function readShow(library: Library, id: number, today: string): ShowProgress | undefined {
  const facts = library.titles.get(titleKey("tv", id));
  if (!facts) return undefined;
  const { title, poster_path } = facts;
  return showProgress(library, { id, title, poster_path, release_date: null, added_at: 0 }, today);
}

export interface SeasonRun {
  show_id: number;
  title: string;
  poster_path: string | null;
  season: number;
  episode_count: number;
  /** `returning` is in a long break, and has a date for the next episode. */
  state: "coming" | "running" | "returning" | "ended";
  start_date: string;
  /** The last date TMDB knows. */
  last_date: string;
  /** Whether some episodes have no date yet, so that `last_date` is not the end. */
  is_open: boolean;
  /** The next day with episodes, today included, and the first and last one of that day. */
  next_date: string | null;
  next_first: number | null;
  next_last: number | null;
}

function seasonRun(show: SavedTitle, season: CatalogueSeason, today: string): SeasonRun | null {
  const dated = season.episodes.flatMap(({ air_date, episode }) => (air_date === null ? [] : [{ air_date, episode }]));
  const dates = dated.map((row) => row.air_date).sort(compare);
  const start_date = dates[0] ?? season.air_date;
  const last_date = dates.at(-1) ?? season.air_date;
  if (start_date === null || last_date === null) return null;
  const is_open = dates.length < Math.max(season.episodes.length, season.episode_count);
  const next_date = dates.find((date) => date >= today) ?? null;
  const previous = dates.filter((date) => date < today).at(-1);
  const next = dated.filter((row) => row.air_date === next_date).map((row) => row.episode);

  let state: SeasonRun["state"] = "ended";
  if (start_date > today) state = "coming";
  else if (previous && next_date !== null && next_date > today && daysBetween(previous, next_date) > LONGEST_BREAK) {
    state = "returning";
  }
  // Or a break in the middle: more episodes will come, and the last one is not long ago.
  else if (next_date !== null || (is_open && last_date > addDays(today, -LONGEST_BREAK))) state = "running";
  return {
    show_id: show.id,
    title: show.title,
    poster_path: show.poster_path,
    season: season.season,
    episode_count: season.episode_count,
    state,
    start_date,
    last_date,
    is_open,
    next_date,
    next_first: next.length > 0 ? Math.min(...next) : null,
    next_last: next.length > 0 ? Math.max(...next) : null,
  };
}

/** Every season with a date of the shows in the calendar, by the day it starts. */
export function readSeasonRuns(library: Library, today: string): SeasonRun[] {
  const runs = calendarShows(library).flatMap((show) =>
    (library.seasons.get(show.id) ?? [])
      // Until its episodes are here we can't tell whether a season that started is still running.
      .filter(({ season, is_loaded, air_date }) => season > 0 && (is_loaded || (air_date !== null && air_date > today)))
      .flatMap((season) => seasonRun(show, season, today) ?? []),
  );
  return runs.sort(
    (a, b) => compare(a.start_date, b.start_date) || compare(a.title, b.title) || a.season - b.season,
  );
}

export interface AnnouncedSeason {
  show_id: number;
  title: string;
  poster_path: string | null;
  season: number;
}

/** The next season of every show in the calendar that TMDB lists without any date, by title. */
export function readAnnouncedSeasons(library: Library): AnnouncedSeason[] {
  const hasDate = ({ air_date, episodes }: CatalogueSeason) =>
    air_date !== null || episodes.some((episode) => episode.air_date !== null);
  return calendarShows(library)
    .flatMap(({ id, title, poster_path }) => {
      const status = library.titles.get(titleKey("tv", id))?.status;
      if (status === "Ended" || status === "Canceled") return [];
      const seasons = library.seasons.get(id) ?? [];
      const lastDated = seasons.findLast(hasDate)?.season ?? 0;
      const next = seasons.find(({ season }) => season > lastDated);
      return next ? [{ show_id: id, title, poster_path, season: next.season }] : [];
    })
    .sort((a, b) => compare(a.title, b.title));
}

export interface SeasonProgress {
  season: number;
  name: string;
  episode_count: number;
  air_date: string | null;
  is_loaded: boolean;
  aired: number;
  watched: number;
}

/** The seasons of a show, specials last. */
function seasonsOf({ seasons }: Library, showId: number): CatalogueSeason[] {
  const inOrder = seasons.get(showId) ?? [];
  return [...inOrder.filter((row) => row.season > 0), ...inOrder.filter((row) => row.season === 0)];
}

export function readSeasons(library: Library, showId: number, today: string): SeasonProgress[] {
  const watched = [...(library.watchedEpisodes.get(showId)?.values() ?? [])];
  return seasonsOf(library, showId).map(({ season, name, episode_count, air_date, is_loaded, episodes }) => ({
    season,
    name,
    episode_count,
    air_date,
    is_loaded,
    aired: episodes.filter((row) => isOut(row.air_date, today)).length,
    watched: watched.filter((row) => row.season === season).length,
  }));
}

export interface EpisodeRow {
  key: string;
  season: number;
  episode: number;
  name: string;
  air_date: string | null;
  runtime: number | null;
  is_watched: boolean;
}

/** The episodes of one season, or of every season with specials last. */
export function readEpisodes(library: Library, showId: number, season?: number): EpisodeRow[] {
  const watched = library.watchedEpisodes.get(showId);
  return seasonsOf(library, showId)
    .filter((row) => season === undefined || row.season === season)
    .flatMap((row) =>
      row.episodes.map((episode) => {
        const key = episodeKey(showId, row.season, episode.episode);
        return { key, season: row.season, ...episode, is_watched: watched?.has(key) ?? false };
      }),
    );
}

/** Whether an earlier episode is out and not watched, also in a season that isn't on this phone. */
export function hasUnwatchedBefore(library: Library, showId: number, season: number, episode: number, today: string) {
  // Specials have no place in the order.
  if (season === 0) return false;
  const isEarlier = (row: EpisodeRow) => row.season < season || (row.season === season && row.episode < episode);
  return (
    missingSeasons(library.seasons.get(showId) ?? []).some((row) => row.season < season) ||
    readEpisodes(library, showId).some(
      (row) => row.season > 0 && isEarlier(row) && isOut(row.air_date, today) && !row.is_watched,
    )
  );
}

/* ---------- movies ---------- */

export type MovieState =
  | "digital"
  | "in_theatres"
  /** Out, but no longer in theatres and without a digital date. */
  | "released"
  /** Has a date ahead: `next_date`. */
  | "coming"
  /** No date yet. */
  | "announced"
  | "canceled";

export interface MovieRelease {
  id: number;
  title: string;
  poster_path: string | null;
  state: MovieState;
  is_watched: boolean;
  theatrical_date: string | null;
  theatrical_country: string | null;
  digital_date: string | null;
  digital_country: string | null;
  /** The first release anywhere. */
  first_date: string | null;
  /** The next date ahead, if there is one. */
  next_date: string | null;
}

type MovieDates = Pick<MovieRelease, "theatrical_date" | "digital_date" | "first_date">;

function movieState({ theatrical_date, digital_date, first_date }: MovieDates, status: string | null, today: string): MovieState {
  if (isOut(digital_date, today)) return "digital";
  if (theatrical_date !== null && theatrical_date <= today) {
    return theatrical_date > addDays(today, -DAYS_IN_THEATRES) ? "in_theatres" : "released";
  }
  if (status === "Canceled") return "canceled";
  if (theatrical_date !== null || digital_date !== null) return "coming";
  if (first_date === null) return "announced";
  return first_date <= today ? "released" : "coming";
}

function nextDate({ theatrical_date, digital_date, first_date }: MovieDates, today: string): string | null {
  const isAhead = (date: string | null) => date !== null && date > today;
  if (isAhead(theatrical_date)) return theatrical_date;
  if (isAhead(digital_date)) return digital_date;
  return theatrical_date === null && digital_date === null && isAhead(first_date) ? first_date : null;
}

function movieRelease(library: Library, { id, title, poster_path, release_date }: SavedTitle, today: string): MovieRelease {
  const facts = library.titles.get(titleKey("movie", id));
  const dates = {
    theatrical_date: facts?.theatrical_date ?? null,
    digital_date: facts?.digital_date ?? null,
    first_date: facts?.first_date ?? (release_date || null),
  };
  return {
    id,
    title,
    poster_path,
    state: movieState(dates, facts?.status ?? null, today),
    is_watched: isMovieWatched(library, id),
    ...dates,
    theatrical_country: facts?.theatrical_country ?? null,
    digital_country: facts?.digital_country ?? null,
    next_date: nextDate(dates, today),
  };
}

const MOVIE_ORDER: Record<MovieState, number> = {
  digital: 0,
  released: 0,
  in_theatres: 1,
  coming: 2,
  announced: 3,
  canceled: 4,
};

/** Every saved movie: what you can watch first, then what is coming by date, watched ones last. */
export function readMovies(library: Library, today: string, listId?: string): MovieRelease[] {
  const day = ({ state, next_date }: MovieRelease) => (state === "coming" ? (next_date ?? "") : "");
  const watchedAt = ({ id }: MovieRelease) => library.watchedMovies.get(id) ?? 0;
  // They come in the order they were added, newest first, and sorting keeps that where the rest is equal.
  return savedTitles(library, "movie", listId)
    .map((saved) => movieRelease(library, saved, today))
    .sort(
      (a, b) =>
        Number(a.is_watched) - Number(b.is_watched) ||
        MOVIE_ORDER[a.state] - MOVIE_ORDER[b.state] ||
        compare(day(a), day(b)) ||
        watchedAt(b) - watchedAt(a),
    );
}

/** One movie, saved or not, once its details were opened. */
export function readMovie(library: Library, id: number, today: string): MovieRelease | undefined {
  const facts = library.titles.get(titleKey("movie", id));
  if (!facts) return undefined;
  const { title, poster_path, first_date } = facts;
  return movieRelease(library, { id, title, poster_path, release_date: first_date, added_at: 0 }, today);
}

/** How far you are with a list: what you can watch right now, and what you are done with. */
export interface ListCount {
  ready: number;
  in_theatres: number;
  watched: number;
}

/** The count per list id. Lists with none of these are left out. */
export function readListCounts(library: Library, today: string): Map<string, ListCount> {
  const kinds = new Map<string, keyof ListCount>();
  for (const show of readShowProgress(library, today)) {
    const key = titleKey("tv", show.id);
    if (show.state === "ready") kinds.set(key, "ready");
    else if (isDone(show)) kinds.set(key, "watched");
  }
  for (const movie of readMovies(library, today)) {
    const key = titleKey("movie", movie.id);
    if (movie.is_watched) kinds.set(key, "watched");
    else if (movie.state === "digital" || movie.state === "released") kinds.set(key, "ready");
    else if (movie.state === "in_theatres") kinds.set(key, "in_theatres");
  }
  const counts = new Map<string, ListCount>();
  for (const { list_id, media_type, id } of library.items) {
    const kind = kinds.get(titleKey(media_type, id));
    if (!kind) continue;
    const count = counts.get(list_id) ?? { ready: 0, in_theatres: 0, watched: 0 };
    count[kind] += 1;
    counts.set(list_id, count);
  }
  return counts;
}

/** One season, once the details of its show are here. */
export function readSeason({ titles, seasons }: Library, showId: number, season: number) {
  const show = titles.get(titleKey("tv", showId));
  const row = seasons.get(showId)?.find((each) => each.season === season);
  if (!show || !row) return undefined;
  return { show_title: show.title, name: row.name, episode_count: row.episode_count, is_loaded: row.is_loaded };
}
