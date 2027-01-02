import type { MediaType } from "@cinq/tmdb";
import { addDays, atHour, formatDate, formatWeekday, localToday } from "@/lib/calendar-date";
import { t } from "@/locales/text";
import { isMovieWatched, type Library } from "../library";
import { episodeKey, titleKey } from "../progress/keys";
import { followedShows, readEpisodes } from "../progress/progress-rows";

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
const DAYS_BEFORE_THEATRES = 30;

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

/** An alert this phone has planned or shown. */
export interface PlannedAlert {
  fire_at: number;
  title: string;
  body: string;
}

/** By alert id. */
export type PlannedAlerts = Record<string, PlannedAlert>;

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
}

interface SavedTitle {
  media_type: MediaType;
  id: number;
  title: string;
  added_at: number;
}

/** Every saved title that isn't muted once, as it was first added, and the shows you are in the middle of. */
function wantedTitles(library: Library): SavedTitle[] {
  const { items, muted } = library;
  const titles = new Map<string, SavedTitle>();
  // Newest first, so the last one is the first one added.
  for (const item of items) {
    const key = titleKey(item.media_type, item.id);
    if (!muted.has(key)) titles.set(key, item);
  }
  const followed = followedShows(library).map(({ id, title, added_at }) => ({ media_type: "tv" as const, id, title, added_at }));
  return [...titles.values(), ...followed];
}

function movieAlerts(library: Library, { id, title, added_at }: SavedTitle): WantedAlert[] {
  const facts = library.titles.get(titleKey("movie", id));
  if (!facts || isMovieWatched(library, id)) return [];
  const { theatrical_date, theatrical_country, digital_date, digital_country, first_date } = facts;
  const alert = (kind: Kind, release_date: string, country: string | null, date = release_date): WantedAlert => ({
    id: `${titleKey("movie", id)}:${kind}`,
    kind,
    media_type: "movie",
    media_id: id,
    title,
    date,
    release_date,
    country,
    season: null,
    first_episode: null,
    last_episode: null,
    added_at,
  });
  const alerts: WantedAlert[] = [];
  if (theatrical_date !== null) {
    alerts.push(alert("soon", theatrical_date, theatrical_country, addDays(theatrical_date, -DAYS_BEFORE_THEATRES)));
    alerts.push(alert("theatres", theatrical_date, theatrical_country));
  }
  if (digital_date !== null) alerts.push(alert("digital", digital_date, digital_country));
  if (alerts.length === 0 && first_date !== null) alerts.push(alert("release", first_date, null));
  return alerts;
}

/** One alert for all episodes of a season that come out on the same day. */
function episodeAlerts(library: Library, { id, title, added_at }: SavedTitle): WantedAlert[] {
  const isWatching = library.watchedEpisodes.has(id);
  const days = new Map<string, WantedAlert>();
  for (const { season, episode, air_date, is_watched } of readEpisodes(library, id)) {
    if (season === 0 || air_date === null || is_watched) continue;
    const day = `${season}/${air_date}`;
    const alert = days.get(day);
    if (alert) {
      alert.last_episode = episode;
      continue;
    }
    days.set(day, {
      id: episodeKey(id, season, episode),
      kind: "episodes",
      media_type: "tv",
      media_id: id,
      title,
      date: air_date,
      release_date: air_date,
      country: null,
      season,
      first_episode: episode,
      last_episode: episode,
      added_at,
    });
  }
  return [...days.values()].filter((alert) => isWatching || alert.first_episode === 1);
}

/**
 * What to alert about. Movies: a month before theatres, in theatres, on digital. Shows:
 * every new episode if you are watching it, and otherwise only the start of a season.
 */
function readWanted(library: Library, today: string): WantedAlert[] {
  const [from, to] = [addDays(today, -DAYS_LATE), addDays(today, DAYS_AHEAD)];
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return wantedTitles(library)
    .flatMap((saved) => (saved.media_type === "movie" ? movieAlerts(library, saved) : episodeAlerts(library, saved)))
    .filter(({ date }) => date >= from && date <= to)
    .sort((a, b) => compare(a.date, b.date) || compare(a.title, b.title))
    .slice(0, MAX_PLANNED);
}

/**
 * Names the day instead of saying "today": some phones hold alerts back while the app is closed
 * (see PLAN.md), and the text must still be true when it is read a day later.
 */
function describe(alert: WantedAlert, today: string, region: string): string {
  const isLate = alert.date < today;
  const releaseDay = formatWeekday(alert.release_date, today);
  const since = formatDate(alert.release_date, today);
  const country =
    alert.country && alert.country !== region ? ` ${t("release.countryDate", { country: alert.country })}` : "";
  switch (alert.kind) {
    case "soon":
      return t("alerts.comesToTheatres", { day: releaseDay }) + country;
    case "theatres":
      return (
        (isLate ? t("release.inTheatresSince", { date: since }) : t("alerts.inTheatresOn", { day: releaseDay })) +
        country
      );
    case "digital":
      return (
        (isLate ? t("release.onDigitalSince", { date: since }) : t("alerts.onDigitalOn", { day: releaseDay })) + country
      );
    case "release":
      return isLate ? t("alerts.outSince", { date: since }) : t("alerts.outOn", { day: releaseDay });
    default: {
      const season = alert.season ?? 1;
      const first = alert.first_episode ?? 1;
      const last = alert.last_episode ?? first;
      const isOne = first === last;
      const episodes = isOne
        ? t("progress.episodeCode", { season, episode: first })
        : t("progress.episodeCodeRange", { season, first, last });
      if (isLate) return t("alerts.cameOut", { episodes, date: formatDate(alert.date, today) });
      if (first === 1) return t("alerts.seasonStarts", { season, day: releaseDay });
      // Not "is out": an American evening show comes hours after nine in the morning elsewhere.
      return isOne
        ? t("alerts.episodeComesOut", { episode: episodes, day: releaseDay })
        : t("alerts.episodesComeOut", { episodes, day: releaseDay });
    }
  }
}

interface PlanInput {
  library: Library;
  notifier: Notifier;
  region: string;
  now?: Date;
  /**
   * Hand over every alert again: force-stopping an app makes Android forget them. Those whose
   * time passed without being shown come at once.
   */
  isFirstTime?: boolean;
}

/**
 * Brings the system's scheduled notifications in line with the dates on this phone. `planned` is
 * what the last run left, and is brought up to date along the way.
 */
export async function planAlerts(
  planned: PlannedAlerts,
  { library, notifier, region, now = new Date(), isFirstTime = false }: PlanInput,
) {
  const today = localToday(now);
  const wanted = readWanted(library, today);
  const missed = new Set(isFirstTime ? await notifier.waiting() : []);

  for (const alert of wanted) {
    const before = planned[alert.id];
    const morning = atHour(alert.date, ALERT_HOUR).getTime();
    const isAhead = morning > now.getTime();
    const wasShown = before !== undefined && before.fire_at <= now.getTime() && !missed.has(alert.id);
    if (!isAhead) {
      // It was already out when it was saved: that is no news.
      const isNews = alert.added_at < atHour(alert.date, 0).getTime();
      if (wasShown || !isNews) continue;
    }
    const { title, media_type, media_id } = alert;
    const next = { fire_at: isAhead ? morning : now.getTime(), title, body: describe(alert, today, region) };
    const isSame = before?.fire_at === next.fire_at && before.title === title && before.body === next.body;
    if (isSame && !isFirstTime) continue;
    const fireAt = isAhead ? morning : null;
    await notifier.schedule({ id: alert.id, title, body: next.body, fireAt, media_type, media_id });
    planned[alert.id] = next;
  }

  await cancelPlanned(planned, notifier, { keep: wanted.map((alert) => alert.id), now });
  const forgetBefore = atHour(addDays(today, -DAYS_REMEMBERED), 0).getTime();
  for (const [id, { fire_at }] of Object.entries(planned)) if (fire_at < forgetBefore) delete planned[id];
}

/** Cancels what is planned but not shown yet, except `keep`. */
export async function cancelPlanned(
  planned: PlannedAlerts,
  notifier: Pick<Notifier, "cancel">,
  { keep = [], now = new Date() }: { keep?: string[]; now?: Date } = {},
) {
  const wanted = new Set(keep);
  for (const [id, { fire_at }] of Object.entries(planned)) {
    if (fire_at <= now.getTime() || wanted.has(id)) continue;
    await notifier.cancel(id);
    delete planned[id];
  }
}
