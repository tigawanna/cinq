import type { MovieRelease, ShowProgress } from "@/data-access-layer/library/progress/progress-rows";
import { daysBetween, formatDate, formatDay } from "@/lib/calendar-date";
import { t } from "@/locales/text";

/** The words for where a show or movie is. `region` is the country the user chose. */

export function episodeRange(season: number, first: number, last = first): string {
  if (season === 0) {
    return last > first ? t("progress.specialRange", { first, last }) : t("progress.special", { episode: first });
  }
  return last > first
    ? t("progress.episodeCodeRange", { season, first, last })
    : t("progress.episodeCode", { season, episode: first });
}

/** TMDB calls an episode without a title "Episode 4", which says nothing new. */
export function episodeName(name: string | null): string | null {
  return name && !/^episode \d+$/i.test(name) ? name : null;
}

const join = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(" · ");

export function countEpisodes(count: number): string {
  return t("progress.episodes", { count });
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
      return { main: join(next, episodeName(show.episode_name)), detail: t("progress.leftToWatch", { number: left }) };
    case "upcoming": {
      const main = episodesText(season ?? 1, episode ?? 1, show.last_episode_that_day ?? 1, show.episode_name);
      return { main, detail: formatDay(air_date ?? today, today) };
    }
    case "waiting":
      return {
        main: next || t("progress.youreUpToDate"),
        detail: next ? t("release.noDateYet") : t("progress.nothingNewIsAnnounced"),
      };
    case "finished":
      return { main: t("progress.finished"), detail: countEpisodes(show.watched) };
    default:
      return { main: t("progress.gettingItsEpisodes"), detail: t("progress.gettingEpisodesHint") };
  }
}

const from = (country: string | null, region: string) => (country && country !== region ? ` (${country})` : "");

export function movieText(movie: MovieRelease, today: string, region: string): { main: string; detail: string } {
  const theatres = from(movie.theatrical_country, region);
  const digital = from(movie.digital_country, region);
  const digitalAhead =
    movie.digital_date && movie.digital_date > today
      ? t("release.onDigital", { date: formatDate(movie.digital_date, today) }) + digital
      : "";
  switch (movie.state) {
    case "digital":
      return {
        main: t("release.onDigitalSince", { date: formatDate(movie.digital_date ?? today, today) }) + digital,
        detail: movie.theatrical_date
          ? t("release.inTheatres", { date: formatDate(movie.theatrical_date, today) }) + theatres
          : "",
      };
    case "in_theatres":
      return {
        main: t("release.inTheatresSince", { date: formatDate(movie.theatrical_date ?? today, today) }) + theatres,
        detail: digitalAhead || t("release.noDigitalDateYet"),
      };
    case "released": {
      const date = movie.theatrical_date ?? movie.first_date;
      return {
        main: date
          ? t("release.releasedOn", { date: formatDate(date, today) }) + (movie.theatrical_date ? theatres : "")
          : t("release.released"),
        detail: digitalAhead,
      };
    }
    case "coming": {
      const date = movie.next_date ?? today;
      const days = daysBetween(today, date);
      const detail = days === 1 ? t("dates.tomorrow") : t("release.inDays", { count: days });
      if (date === movie.theatrical_date)
        return { main: t("release.inTheatres", { date: formatDate(date, today) }) + theatres, detail };
      if (date === movie.digital_date)
        return { main: t("release.onDigital", { date: formatDate(date, today) }) + digital, detail };
      return { main: t("release.out", { date: formatDate(date, today) }), detail };
    }
    case "canceled":
      return { main: t("release.canceled"), detail: "" };
    default:
      return { main: t("release.announced"), detail: t("release.noDateYet") };
  }
}
