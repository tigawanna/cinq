import type { MovieRelease, ShowProgress } from "@/data-access-layer/event-sourced-sqlite/progress/progress-rows";
import { daysBetween, formatDate, formatDay } from "@/lib/calendar-date";

/** The words for where a show or movie is. `region` is the country the user chose. */

export function episodeRange(season: number, first: number, last = first): string {
  const start = season === 0 ? `Special ${first}` : `S${season} E${first}`;
  return last > first ? `${start}–${season === 0 ? "" : "E"}${last}` : start;
}

/** TMDB calls an episode without a title "Episode 4", which says nothing new. */
export function episodeName(name: string | null): string | null {
  return name && !/^episode \d+$/i.test(name) ? name : null;
}

const join = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(" · ");

export function countEpisodes(count: number): string {
  return `${count} episode${count === 1 ? "" : "s"}`;
}

/** One episode with its name, or several that come out together without. */
export function episodesText(season: number, first: number, last: number, name: string | null): string {
  return join(episodeRange(season, first, last), last > first ? null : episodeName(name));
}

/** Two lines: the episode it is about, and how that stands. */
export function showText(show: ShowProgress, today: string): { main: string; detail: string } {
  const { season, episode, air_date, state } = show;
  const next = season !== null && episode !== null ? episodeRange(season, episode) : "";
  const left = show.aired - show.watched;
  switch (state) {
    case "ready":
      return { main: join(next, episodeName(show.episode_name)), detail: `${left} to watch` };
    case "upcoming": {
      const main = episodesText(season ?? 1, episode ?? 1, show.last_episode_that_day ?? 1, show.episode_name);
      return { main, detail: formatDay(air_date ?? today, today) };
    }
    case "waiting":
      return { main: next || "You're up to date", detail: next ? "No date yet" : "Nothing new is announced" };
    case "finished":
      return { main: "Finished", detail: countEpisodes(show.watched) };
    default:
      return { main: "Getting its episodes", detail: "Needs a connection the first time" };
  }
}

const from = (country: string | null, region: string) => (country && country !== region ? ` (${country})` : "");

export function movieText(movie: MovieRelease, today: string, region: string): { main: string; detail: string } {
  const theatres = from(movie.theatrical_country, region);
  const digital = from(movie.digital_country, region);
  const digitalAhead =
    movie.digital_date && movie.digital_date > today
      ? `On digital ${formatDate(movie.digital_date, today)}${digital}`
      : "";
  switch (movie.state) {
    case "digital":
      return {
        main: `On digital since ${formatDate(movie.digital_date ?? today, today)}${digital}`,
        detail: movie.theatrical_date ? `In theatres ${formatDate(movie.theatrical_date, today)}${theatres}` : "",
      };
    case "in_theatres":
      return {
        main: `In theatres since ${formatDate(movie.theatrical_date ?? today, today)}${theatres}`,
        detail: digitalAhead || "No digital date yet",
      };
    case "released": {
      const date = movie.theatrical_date ?? movie.first_date;
      return {
        main: date ? `Released ${formatDate(date, today)}${movie.theatrical_date ? theatres : ""}` : "Released",
        detail: digitalAhead,
      };
    }
    case "coming": {
      const date = movie.next_date ?? today;
      const days = daysBetween(today, date);
      const detail = days === 1 ? "Tomorrow" : `In ${days} days`;
      if (date === movie.theatrical_date) return { main: `In theatres ${formatDate(date, today)}${theatres}`, detail };
      if (date === movie.digital_date) return { main: `On digital ${formatDate(date, today)}${digital}`, detail };
      return { main: `Out ${formatDate(date, today)}`, detail };
    }
    case "canceled":
      return { main: "Canceled", detail: "" };
    default:
      return { main: "Announced", detail: "No date yet" };
  }
}
