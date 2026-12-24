import type { MediaType } from "@cinq/tmdb";
import { sql, type SQL } from "drizzle-orm";
import type { AppDatabase } from "../open-database";
import { titleKey } from "./keys";

/**
 * Reads for the lists, the calendar and a title's page. `today` is the date on this
 * phone (`localToday`). An episode is out when its date is today or earlier, and an
 * episode without a date is not out.
 */

type Db = Pick<AppDatabase, "db">;

/** How long a movie counts as being in theatres. TMDB doesn't say when it leaves. */
export const DAYS_IN_THEATRES = 60;

/** How long a season without a next date still counts as running. */
const LONGEST_BREAK = 60;

/** Every saved title of one kind once, as it was last added. In one list, or in all of them. */
const savedTitles = (type: MediaType, listId?: string) => sql`
  SELECT id, title, poster_path, release_date, max(added_at) AS added_at
  FROM watchlist_items WHERE media_type = ${type} ${listId ? sql`AND list_id = ${listId}` : sql``} GROUP BY id`;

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

/** `titles` must have the columns id, title, poster_path and added_at. */
const showProgress = (titles: SQL, today: string) => sql`
    WITH saved AS (${titles}),
    counts AS (
      SELECT e.show_id, count(*) AS aired, count(w.key) AS watched
      -- CROSS makes SQLite start at the saved shows, not at every episode it knows.
      FROM saved CROSS JOIN catalogue_episodes e ON e.show_id = saved.id
      LEFT JOIN watched_episodes w ON w.key = e.key
      WHERE e.season > 0 AND e.air_date <= ${today}
      GROUP BY e.show_id
    ),
    upcoming AS (
      SELECT saved.*,
        c.status,
        c.key IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM catalogue_seasons s
          WHERE s.show_id = saved.id AND s.season > 0 AND s.episode_count > 0 AND s.loaded_at IS NULL
        ) AS is_loaded,
        (SELECT max(watched_at) FROM watched_episodes w WHERE w.show_id = saved.id) AS last_watched_at,
        (
          SELECT e.key FROM catalogue_episodes e
          WHERE e.show_id = saved.id AND e.season > 0
            AND NOT EXISTS (SELECT 1 FROM watched_episodes w WHERE w.key = e.key)
          ORDER BY
            CASE WHEN e.air_date <= ${today} THEN 0 WHEN e.air_date IS NOT NULL THEN 1 ELSE 2 END,
            e.season, e.episode
          LIMIT 1
        ) AS next_key
      FROM saved LEFT JOIN catalogue_titles c ON c.key = 'tv:' || saved.id
    ),
    shows AS (
      SELECT upcoming.*, n.season, n.episode, n.name AS episode_name, n.air_date,
        CASE
          WHEN n.air_date <= ${today} THEN 'ready'
          WHEN NOT is_loaded THEN 'loading'
          WHEN n.air_date IS NOT NULL THEN 'upcoming'
          WHEN n.key IS NULL AND status IN ('Ended', 'Canceled') THEN 'finished'
          ELSE 'waiting'
        END AS state
      FROM upcoming LEFT JOIN catalogue_episodes n ON n.key = upcoming.next_key
    )
    SELECT shows.id, shows.title, shows.poster_path, state,
      coalesce(counts.aired, 0) AS aired, coalesce(counts.watched, 0) AS watched,
      shows.season, shows.episode, episode_name, shows.air_date,
      (
        SELECT max(e.episode) FROM catalogue_episodes e
        WHERE e.show_id = shows.id AND e.season = shows.season AND e.air_date = shows.air_date
          AND NOT EXISTS (SELECT 1 FROM watched_episodes w WHERE w.key = e.key)
      ) AS last_episode_that_day
    FROM shows LEFT JOIN counts ON counts.show_id = shows.id
    ORDER BY
      CASE state WHEN 'ready' THEN 0 WHEN 'upcoming' THEN 1 WHEN 'loading' THEN 2 WHEN 'waiting' THEN 3 ELSE 4 END,
      CASE WHEN state = 'upcoming' THEN shows.air_date END,
      -- The show you watched, saved or got a new episode of most recently.
      max(shows.added_at, coalesce(last_watched_at, 0), coalesce(unixepoch(shows.air_date) * 1000, 0)) DESC`;

/** Every saved show with where you are in it: ready ones first, then by date. */
export const readShowProgress = ({ db }: Db, today: string, listId?: string) =>
  db.all<ShowProgress>(showProgress(savedTitles("tv", listId), today));

/** One show, saved or not, once its details were opened. */
export function readShow({ db }: Db, id: number, today: string): ShowProgress | undefined {
  const titles = sql`SELECT id, title, poster_path, 0 AS added_at FROM catalogue_titles WHERE key = ${titleKey("tv", id)}`;
  return db.all<ShowProgress>(showProgress(titles, today))[0];
}

export interface SeasonRun {
  show_id: number;
  title: string;
  poster_path: string | null;
  season: number;
  episode_count: number;
  state: "coming" | "running" | "ended";
  start_date: string;
  /** The last date TMDB knows. */
  last_date: string;
  /** Whether some episodes have no date yet, so that `last_date` is not the end. */
  is_open: 0 | 1;
  /** The next day with episodes, today included, and the first and last one of that day. */
  next_date: string | null;
  next_first: number | null;
  next_last: number | null;
}

/** Every season with a date of every saved show, by the day it starts. */
export function readSeasonRuns({ db }: Db, today: string): SeasonRun[] {
  return db.all<SeasonRun>(sql`
    WITH saved AS (${savedTitles("tv")}),
    runs AS (
      SELECT saved.id AS show_id, saved.title, saved.poster_path, s.season, s.episode_count,
        coalesce(min(e.air_date), s.air_date) AS start_date,
        coalesce(max(e.air_date), s.air_date) AS last_date,
        count(e.air_date) < max(count(e.key), s.episode_count) AS is_open,
        min(CASE WHEN e.air_date >= ${today} THEN e.air_date END) AS next_date
      FROM saved JOIN catalogue_seasons s ON s.show_id = saved.id AND s.season > 0
      LEFT JOIN catalogue_episodes e ON e.show_id = s.show_id AND e.season = s.season
      -- Until its episodes are here we can't tell whether a season that started is still running.
      WHERE s.loaded_at IS NOT NULL OR s.air_date > ${today}
      GROUP BY s.key
    )
    SELECT runs.*,
      CASE
        WHEN start_date > ${today} THEN 'coming'
        WHEN next_date IS NOT NULL THEN 'running'
        -- A break in the middle: more episodes will come, and the last one is not long ago.
        WHEN is_open AND last_date > date(${today}, ${`-${LONGEST_BREAK} days`}) THEN 'running'
        ELSE 'ended'
      END AS state,
      (SELECT min(episode) FROM catalogue_episodes e
        WHERE e.show_id = runs.show_id AND e.season = runs.season AND e.air_date = next_date) AS next_first,
      (SELECT max(episode) FROM catalogue_episodes e
        WHERE e.show_id = runs.show_id AND e.season = runs.season AND e.air_date = next_date) AS next_last
    FROM runs WHERE start_date IS NOT NULL
    ORDER BY start_date, title, season`);
}

export interface SeasonProgress {
  season: number;
  name: string;
  episode_count: number;
  air_date: string | null;
  is_loaded: 0 | 1;
  aired: number;
  watched: number;
}

/** The seasons of a show, specials last. */
export function readSeasons({ db }: Db, showId: number, today: string): SeasonProgress[] {
  return db.all<SeasonProgress>(sql`
    SELECT s.season, s.name, s.episode_count, s.air_date, s.loaded_at IS NOT NULL AS is_loaded,
      (
        SELECT count(*) FROM catalogue_episodes e
        WHERE e.show_id = s.show_id AND e.season = s.season AND e.air_date <= ${today}
      ) AS aired,
      (SELECT count(*) FROM watched_episodes w WHERE w.show_id = s.show_id AND w.season = s.season) AS watched
    FROM catalogue_seasons s WHERE s.show_id = ${showId}
    ORDER BY s.season = 0, s.season`);
}

export interface EpisodeRow {
  key: string;
  season: number;
  episode: number;
  name: string;
  air_date: string | null;
  runtime: number | null;
  is_watched: 0 | 1;
}

/** The episodes of one season, or of every season with specials last. */
export function readEpisodes({ db }: Db, showId: number, season?: number): EpisodeRow[] {
  return db.all<EpisodeRow>(sql`
    SELECT e.key, e.season, e.episode, e.name, e.air_date, e.runtime, w.key IS NOT NULL AS is_watched
    FROM catalogue_episodes e LEFT JOIN watched_episodes w ON w.key = e.key
    WHERE e.show_id = ${showId} ${season === undefined ? sql`` : sql`AND e.season = ${season}`}
    ORDER BY e.season = 0, e.season, e.episode`);
}

/** Whether an earlier episode is out and not watched, also in a season that isn't on this phone. */
export function hasUnwatchedBefore({ db }: Db, showId: number, season: number, episode: number, today: string) {
  // Specials have no place in the order.
  if (season === 0) return false;
  const found = db.all(sql`
    SELECT 1 FROM catalogue_episodes e
    WHERE e.show_id = ${showId} AND e.season > 0 AND e.air_date <= ${today}
      AND (e.season, e.episode) < (${season}, ${episode})
      AND NOT EXISTS (SELECT 1 FROM watched_episodes w WHERE w.key = e.key)
    UNION ALL
    SELECT 1 FROM catalogue_seasons s
    WHERE s.show_id = ${showId} AND s.season > 0 AND s.season < ${season}
      AND s.episode_count > 0 AND s.loaded_at IS NULL
    LIMIT 1`);
  return found.length > 0;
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
  is_watched: 0 | 1;
  theatrical_date: string | null;
  theatrical_country: string | null;
  digital_date: string | null;
  digital_country: string | null;
  /** The first release anywhere. */
  first_date: string | null;
  /** The next date ahead, if there is one. */
  next_date: string | null;
}

/** `titles` must have the columns id, title, poster_path, release_date and added_at. */
const movieReleases = (titles: SQL, today: string) => sql`
  WITH titles AS (${titles}),
  dated AS (
    SELECT titles.id, titles.title, titles.poster_path, titles.added_at, c.status, w.watched_at,
      c.theatrical_date, c.theatrical_country, c.digital_date, c.digital_country,
      coalesce(c.first_date, nullif(titles.release_date, '')) AS first_date
    FROM titles
    LEFT JOIN catalogue_titles c ON c.key = 'movie:' || titles.id
    LEFT JOIN watched_movies w ON w.key = 'movie:' || titles.id
  ),
  movies AS (
    SELECT *,
      watched_at IS NOT NULL AS is_watched,
      CASE
        WHEN digital_date <= ${today} THEN 'digital'
        WHEN theatrical_date <= ${today} AND theatrical_date > date(${today}, ${`-${DAYS_IN_THEATRES} days`}) THEN 'in_theatres'
        WHEN theatrical_date <= ${today} THEN 'released'
        WHEN status = 'Canceled' THEN 'canceled'
        WHEN theatrical_date IS NOT NULL OR digital_date IS NOT NULL THEN 'coming'
        WHEN first_date <= ${today} THEN 'released'
        WHEN first_date IS NOT NULL THEN 'coming'
        ELSE 'announced'
      END AS state,
      CASE
        WHEN theatrical_date > ${today} THEN theatrical_date
        WHEN digital_date > ${today} THEN digital_date
        WHEN theatrical_date IS NULL AND digital_date IS NULL AND first_date > ${today} THEN first_date
      END AS next_date
    FROM dated
  )
  SELECT id, title, poster_path, state, is_watched, theatrical_date, theatrical_country,
    digital_date, digital_country, first_date, next_date
  FROM movies`;

/** Every saved movie: what you can watch first, then what is coming by date, watched ones last. */
export function readMovies({ db }: Db, today: string, listId?: string): MovieRelease[] {
  return db.all<MovieRelease>(sql`
    ${movieReleases(savedTitles("movie", listId), today)}
    ORDER BY is_watched,
      CASE state
        WHEN 'digital' THEN 0 WHEN 'released' THEN 0 WHEN 'in_theatres' THEN 1 WHEN 'coming' THEN 2
        WHEN 'announced' THEN 3 ELSE 4
      END,
      CASE WHEN state = 'coming' THEN next_date END,
      watched_at DESC, added_at DESC`);
}

/** One movie, saved or not, once its details were opened. */
export function readMovie({ db }: Db, id: number, today: string): MovieRelease | undefined {
  const titles = sql`
    SELECT id, title, poster_path, first_date AS release_date, 0 AS added_at
    FROM catalogue_titles WHERE key = ${titleKey("movie", id)}`;
  return db.all<MovieRelease>(movieReleases(titles, today))[0];
}

/** What you can watch in a list right now. */
export interface ReadyCount {
  ready: number;
  in_theatres: number;
}

/** The count per list id. Lists with nothing to watch are left out. */
export function readReadyCounts(db: Db, today: string): Map<string, ReadyCount> {
  const ready = new Set<string>();
  const inTheatres = new Set<string>();
  for (const show of readShowProgress(db, today)) {
    if (show.state === "ready") ready.add(titleKey("tv", show.id));
  }
  for (const movie of readMovies(db, today)) {
    if (movie.is_watched) continue;
    if (movie.state === "digital" || movie.state === "released") ready.add(titleKey("movie", movie.id));
    if (movie.state === "in_theatres") inTheatres.add(titleKey("movie", movie.id));
  }
  const counts = new Map<string, ReadyCount>();
  const saved = db.db.all<{ list_id: string; media_type: MediaType; id: number }>(
    sql`SELECT list_id, media_type, id FROM watchlist_items`,
  );
  for (const { list_id, media_type, id } of saved) {
    const key = titleKey(media_type, id);
    if (!ready.has(key) && !inTheatres.has(key)) continue;
    const count = counts.get(list_id) ?? { ready: 0, in_theatres: 0 };
    if (ready.has(key)) count.ready += 1;
    else count.in_theatres += 1;
    counts.set(list_id, count);
  }
  return counts;
}

export function readSeason({ db }: Db, showId: number, season: number) {
  return db.all<{ show_title: string; name: string; episode_count: number; is_loaded: 0 | 1 }>(sql`
    SELECT c.title AS show_title, s.name, s.episode_count, s.loaded_at IS NOT NULL AS is_loaded
    FROM catalogue_seasons s JOIN catalogue_titles c ON c.key = 'tv:' || s.show_id
    WHERE s.show_id = ${showId} AND s.season = ${season}`)[0];
}

export function readIsMuted({ db }: Db, type: MediaType, id: number): boolean {
  return db.all(sql`SELECT 1 FROM muted_titles WHERE key = ${titleKey(type, id)}`).length > 0;
}
