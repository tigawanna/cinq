import { plannedAlerts } from "@cinq/db/phone/private-lists";
import type { MediaType } from "@cinq/tmdb";
import { eq, sql } from "drizzle-orm";
import { addDays, atHour, formatDate, formatWeekday, localToday } from "@/lib/calendar-date";
import type { AppDatabase } from "../open-database";

/**
 * Release alerts are planned on the phone, from the dates it has, and handed to the system
 * ahead of time. So they also come without a connection, and no server has to know what
 * someone is waiting for. Planning again is cheap and changes only what is different.
 */

/** In the morning of the day itself, in the phone's own time. */
const ALERT_HOUR = 9;
/** A date that TMDB learns about late still gives an alert this many days after it. */
const DAYS_LATE = 3;
const DAYS_AHEAD = 60;
/** The system holds a limited number. The nearest ones are planned; the rest follow later. */
const MAX_PLANNED = 60;
const DAYS_REMEMBERED = 90;

export interface Alert {
  /** What it is about, such as `movie:603:digital`. */
  id: string;
  title: string;
  body: string;
  /** Null: show it now. */
  fireAt: number | null;
  media_type: MediaType;
  media_id: number;
}

/** The phone's notifications. */
export interface Notifier {
  /** Replaces the one with the same id. */
  schedule: (alert: Alert) => Promise<unknown>;
  cancel: (id: string) => Promise<unknown>;
  /** The ids that were handed over and not shown yet. */
  waiting: () => Promise<string[]>;
}

type Kind = "soon" | "theatres" | "digital" | "release" | "episodes";

interface WantedAlert {
  id: string;
  kind: Kind;
  media_type: MediaType;
  media_id: number;
  title: string;
  /** The day it is for. */
  date: string;
  /** The day it is about: another one only for `soon`. */
  release_date: string;
  country: string | null;
  season: number | null;
  first_episode: number | null;
  last_episode: number | null;
  added_at: number;
  planned_fire_at: number | null;
  planned_title: string | null;
  planned_body: string | null;
}

/**
 * What to alert about. Movies: a month before theatres, in theatres, on digital. Shows:
 * every new episode if you are watching it, and otherwise only the start of a season.
 */
function readWanted({ db }: Pick<AppDatabase, "db">, today: string): WantedAlert[] {
  return db.all<WantedAlert>(sql`
    WITH saved AS (
      SELECT i.media_type, i.id, i.title, min(i.added_at) AS added_at
      FROM watchlist_items i
      WHERE NOT EXISTS (SELECT 1 FROM muted_titles m WHERE m.key = i.media_type || ':' || i.id)
      GROUP BY i.media_type, i.id
    ),
    movies AS (
      SELECT saved.*, c.theatrical_date, c.theatrical_country, c.digital_date, c.digital_country, c.first_date
      FROM saved JOIN catalogue_titles c ON c.key = 'movie:' || saved.id
      WHERE saved.media_type = 'movie'
        AND NOT EXISTS (SELECT 1 FROM watched_movies w WHERE w.key = 'movie:' || saved.id)
    ),
    movie_dates AS (
      SELECT 'soon' AS kind, date(theatrical_date, '-30 days') AS date, theatrical_date AS release_date,
        theatrical_country AS country, movies.id, title, added_at
      FROM movies WHERE theatrical_date IS NOT NULL
      UNION ALL
      SELECT 'theatres', theatrical_date, theatrical_date, theatrical_country, id, title, added_at
      FROM movies WHERE theatrical_date IS NOT NULL
      UNION ALL
      SELECT 'digital', digital_date, digital_date, digital_country, id, title, added_at
      FROM movies WHERE digital_date IS NOT NULL
      UNION ALL
      SELECT 'release', first_date, first_date, NULL, id, title, added_at
      FROM movies WHERE theatrical_date IS NULL AND digital_date IS NULL AND first_date IS NOT NULL
    ),
    episodes AS (
      SELECT saved.id, saved.title, saved.added_at, e.season, e.air_date AS date,
        min(e.episode) AS first_episode, max(e.episode) AS last_episode
      FROM saved CROSS JOIN catalogue_episodes e ON e.show_id = saved.id
      WHERE saved.media_type = 'tv' AND e.season > 0
        AND e.air_date BETWEEN ${addDays(today, -DAYS_LATE)} AND ${addDays(today, DAYS_AHEAD)}
        AND NOT EXISTS (SELECT 1 FROM watched_episodes w WHERE w.key = e.key)
      GROUP BY saved.id, e.season, e.air_date
      HAVING min(e.episode) = 1 OR EXISTS (SELECT 1 FROM watched_episodes w WHERE w.show_id = saved.id)
    ),
    wanted AS (
      SELECT 'movie:' || id || ':' || kind AS id, kind, 'movie' AS media_type, id AS media_id, title, date,
        release_date, country, NULL AS season, NULL AS first_episode, NULL AS last_episode, added_at
      FROM movie_dates
      WHERE date BETWEEN ${addDays(today, -DAYS_LATE)} AND ${addDays(today, DAYS_AHEAD)}
      UNION ALL
      SELECT 'tv:' || id || ':s' || season || ':e' || first_episode, 'episodes', 'tv', id, title, date,
        date, NULL, season, first_episode, last_episode, added_at
      FROM episodes
    )
    SELECT wanted.*, p.fire_at AS planned_fire_at, p.title AS planned_title, p.body AS planned_body
    FROM wanted LEFT JOIN planned_alerts p ON p.id = wanted.id
    ORDER BY wanted.date, wanted.title
    LIMIT ${MAX_PLANNED}`);
}

/**
 * Names the day instead of saying "today": some phones hold alerts back while the app is closed
 * (see PLAN.md), and the text must still be true when it is read a day later.
 */
function describe(alert: WantedAlert, today: string, region: string): string {
  const isLate = alert.date < today;
  const releaseDay = formatWeekday(alert.release_date, today);
  const day = isLate ? `since ${formatDate(alert.release_date, today)}` : `on ${releaseDay}`;
  const country = alert.country && alert.country !== region ? ` (${alert.country} date)` : "";
  switch (alert.kind) {
    case "soon":
      return `Comes to theatres on ${releaseDay}${country}`;
    case "theatres":
      return `In theatres ${day}${country}`;
    case "digital":
      return `On digital ${day}${country}`;
    case "release":
      return `Out ${day}`;
    default: {
      const { season, first_episode: first, last_episode: last } = alert;
      const isOne = first === last;
      const episodes = isOne ? `S${season} E${first}` : `S${season} E${first}–E${last}`;
      if (isLate) return `${episodes} came out on ${formatDate(alert.date, today)}`;
      if (first === 1) return `Season ${season} starts on ${releaseDay}`;
      // Not "is out": an American evening show comes hours after nine in the morning elsewhere.
      return `${episodes} ${isOne ? "comes" : "come"} out on ${releaseDay}`;
    }
  }
}

interface PlanInput {
  db: Pick<AppDatabase, "db">;
  notifier: Notifier;
  region: string;
  now?: Date;
  /**
   * Hand over every alert again: force-stopping an app makes Android forget them. Those whose
   * time passed without being shown come at once.
   */
  isFirstTime?: boolean;
}

/** Brings the system's scheduled notifications in line with the dates on this phone. */
export async function planAlerts({ db: database, notifier, region, now = new Date(), isFirstTime = false }: PlanInput) {
  const { db } = database;
  const today = localToday(now);
  const wanted = readWanted(database, today);
  const missed = new Set(isFirstTime ? await notifier.waiting() : []);

  for (const alert of wanted) {
    const morning = atHour(alert.date, ALERT_HOUR).getTime();
    const isAhead = morning > now.getTime();
    const isPast = alert.planned_fire_at !== null && alert.planned_fire_at <= now.getTime();
    const wasShown = isPast && !missed.has(alert.id);
    if (!isAhead) {
      // It was already out when it was saved: that is no news.
      const isNews = alert.added_at < atHour(alert.date, 0).getTime();
      if (wasShown || !isNews) continue;
    }
    const body = describe(alert, today, region);
    const row = { date: alert.date, fire_at: isAhead ? morning : now.getTime(), title: alert.title, body };
    const isSame =
      alert.planned_fire_at === row.fire_at && alert.planned_title === row.title && alert.planned_body === row.body;
    if (isSame && !isFirstTime) continue;
    await notifier.schedule({
      id: alert.id,
      title: row.title,
      body,
      fireAt: isAhead ? morning : null,
      media_type: alert.media_type,
      media_id: alert.media_id,
    });
    db.insert(plannedAlerts)
      .values({ id: alert.id, ...row })
      .onConflictDoUpdate({ target: plannedAlerts.id, set: row })
      .run();
  }

  await cancelPlanned(database, notifier, { keep: wanted.map((alert) => alert.id), now });
  db.run(sql`DELETE FROM planned_alerts WHERE fire_at < ${atHour(addDays(today, -DAYS_REMEMBERED), 0).getTime()}`);
}

/** Cancels what is planned but not shown yet, except `keep`. */
export async function cancelPlanned(
  { db }: Pick<AppDatabase, "db">,
  notifier: Pick<Notifier, "cancel">,
  { keep = [], now = new Date() }: { keep?: string[]; now?: Date } = {},
) {
  const obsolete = db.all<{ id: string }>(sql`
    SELECT id FROM planned_alerts
    WHERE fire_at > ${now.getTime()} AND id NOT IN (SELECT value FROM json_each(${JSON.stringify(keep)}))`);
  for (const { id } of obsolete) {
    await notifier.cancel(id);
    db.delete(plannedAlerts).where(eq(plannedAlerts.id, id)).run();
  }
}
