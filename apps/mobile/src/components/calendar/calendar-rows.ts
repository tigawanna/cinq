import type { MediaType } from "@cinq/tmdb";
import { episodeRange } from "@/components/progress/release-text";
import type { AnnouncedSeason, MovieRelease, SeasonRun } from "@/data-access-layer/library/progress/progress-rows";
import { addDays, daysBetween, formatDate, formatDay, monthHeading } from "@/lib/calendar-date";

export interface CalendarRow {
  key: string;
  type: MediaType;
  id: number;
  title: string;
  posterPath: string | null;
  /** The day it is listed under: the first episode, the first one after a long break, or the release. */
  date: string | null;
  /** The last day something happened, to leave out what is long over. */
  lastDate: string | null;
  state: "coming" | "now" | "over";
  /** Where it stands, in a few words. */
  status: string;
  main: string;
  detail: string;
}

export interface CalendarSection {
  title: string;
  isThisMonth: boolean;
  data: CalendarRow[];
}

/** What ended longer ago than this is only shown on request. */
const RECENT_DAYS = 90;

function until(date: string, today: string): string {
  const days = daysBetween(today, date);
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

export function seasonRow(run: SeasonRun, today: string): CalendarRow {
  const start = formatDate(run.start_date, today);
  const isOneDay = run.start_date === run.last_date;
  let dates = isOneDay ? start : `${start} – ${formatDate(run.last_date, today)}`;
  if (run.is_open) dates = `From ${start}`;
  const episodes = `${run.episode_count} episode${run.episode_count === 1 ? "" : "s"}`;

  const row = {
    key: `tv:${run.show_id}:${run.season}`,
    type: "tv" as const,
    id: run.show_id,
    title: run.title,
    posterPath: run.poster_path,
    date: run.start_date,
    lastDate: run.last_date,
    main: `Season ${run.season} · ${dates}`,
    detail: run.episode_count > 0 ? episodes : "",
  };
  if (run.state === "coming") return { ...row, state: "coming", status: until(run.start_date, today) };
  if (run.next_date !== null && run.next_first !== null) {
    const next = episodeRange(run.season, run.next_first, run.next_last ?? run.next_first);
    const day = formatDay(run.next_date, today);
    if (run.state === "returning") {
      const main = `Season ${run.season} · Back ${formatDate(run.next_date, today)}`;
      return { ...row, date: run.next_date, state: "coming", status: until(run.next_date, today), main, detail: next };
    }
    return { ...row, state: "now", status: "Running now", detail: `${next} · ${day}` };
  }
  if (run.state === "ended") return { ...row, state: "over", status: "Finished airing" };
  return { ...row, state: "now", status: "Running now", detail: "Next episode: no date yet" };
}

export function announcedRow({ show_id, title, poster_path, season }: AnnouncedSeason): CalendarRow {
  return {
    key: `tv:${show_id}:${season}`,
    type: "tv",
    id: show_id,
    title,
    posterPath: poster_path,
    date: null,
    lastDate: null,
    state: "coming",
    status: "Announced",
    main: `Season ${season}`,
    detail: "",
  };
}

/** A movie without any date has no place in a calendar. */
export function movieRow(movie: MovieRelease, today: string, region: string): CalendarRow | null {
  const { theatrical_date, digital_date, first_date, next_date, state } = movie;
  if (state === "announced" || state === "canceled") return null;
  const date = theatrical_date ?? (state === "coming" ? next_date : first_date) ?? digital_date;
  if (!date) return null;
  const from = (country: string | null) => (country && country !== region ? ` (${country})` : "");
  const inTheatres = theatrical_date
    ? `In theatres ${formatDate(theatrical_date, today)}${from(movie.theatrical_country)}`
    : "";
  const onDigital = digital_date ? `On digital ${formatDate(digital_date, today)}${from(movie.digital_country)}` : "";
  const lines = [inTheatres, onDigital].filter(Boolean);

  const row = {
    key: `movie:${movie.id}`,
    type: "movie" as const,
    id: movie.id,
    title: movie.title,
    posterPath: movie.poster_path,
    date,
    lastDate: digital_date && digital_date > date ? digital_date : date,
    main: lines[0] ?? `Out ${formatDate(date, today)}`,
    detail: lines[1] ?? "",
  };
  if (state === "coming") return { ...row, state: "coming", status: until(next_date ?? date, today) };
  if (state === "in_theatres") return { ...row, state: "now", status: "In theatres now" };
  if (state === "digital") return { ...row, state: "over", status: "Out on digital" };
  return { ...row, state: "over", status: "Released" };
}

/** Rows under the month they start in, oldest first, and those without a date at the end. `olderCount` is what was left out. */
export function calendarSections(
  rows: CalendarRow[],
  today: string,
  showOlder: boolean,
): { sections: CalendarSection[]; olderCount: number } {
  const recent = addDays(today, -RECENT_DAYS);
  const isOlder = (row: CalendarRow) => row.state === "over" && row.lastDate !== null && row.lastDate < recent;
  const olderCount = rows.filter(isOlder).length;
  const shown = showOlder ? [...rows] : rows.filter((row) => !isOlder(row));
  const day = (row: CalendarRow) => row.date ?? "9999";
  shown.sort((a, b) => day(a).localeCompare(day(b)) || a.title.localeCompare(b.title));

  const sections: CalendarSection[] = [];
  for (const row of shown) {
    const title = row.date === null ? "No date yet" : monthHeading(row.date, today);
    const last = sections.at(-1);
    if (last?.title === title) last.data.push(row);
    else sections.push({ title, isThisMonth: row.date?.slice(0, 7) === today.slice(0, 7), data: [row] });
  }
  return { sections, olderCount };
}
