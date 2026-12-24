import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CountryReleases, Episode, MovieDetails, TvDetails } from "@cinq/tmdb";
import { ApiError } from "@/data-access-layer/api/errors";
import { addDays } from "@/lib/calendar-date";

/** A made-up TMDB: what is in `shows` and `movies` is what it answers. */
export function createFakeTmdb() {
  const tmdb = {
    shows: new Map<number, { details: TvDetails; episodes: Episode[] }>(),
    movies: new Map<number, MovieDetails>(),
    offline: false,
    requests: [] as string[],
    reset() {
      tmdb.shows.clear();
      tmdb.movies.clear();
      tmdb.offline = false;
      tmdb.requests = [];
    },
    fetchDetails: async (type: "movie" | "tv", id: number) => {
      answer(`${type}:${id}`);
      const found = type === "tv" ? tmdb.shows.get(id)?.details : tmdb.movies.get(id);
      if (!found) throw new ApiError({ status: 404, code: "not_found", message: "No such title" });
      return found;
    },
    fetchEpisodes: async (id: number, seasons: readonly number[]) => {
      answer(`tv:${id} seasons ${seasons.join(",")}`);
      const episodes = tmdb.shows.get(id)?.episodes ?? [];
      return {
        id,
        seasons: seasons.map((season_number) => ({
          season_number,
          episodes: episodes.filter((episode) => episode.season_number === season_number),
        })),
      };
    },
  };
  function answer(request: string) {
    tmdb.requests.push(request);
    if (tmdb.offline) throw new ApiError({ status: 0, code: "network_error", message: "No connection" });
  }
  return tmdb;
}

export type FakeTmdb = ReturnType<typeof createFakeTmdb>;

/** Dates per season; null is an episode without a date. */
export type Seasons = Record<number, (string | null)[]>;

export function addShow(tmdb: FakeTmdb, id: number, seasons: Seasons, extra: Partial<TvDetails> = {}) {
  const episodes = Object.entries(seasons).flatMap(([season, dates]) =>
    dates.map((air_date, index) => ({
      season_number: Number(season),
      episode_number: index + 1,
      name: `S${season} E${index + 1}`,
      air_date,
      runtime: 45,
    })),
  );
  const details = {
    id,
    media_type: "tv",
    name: `Show ${id}`,
    poster_path: "/show.jpg",
    backdrop_path: null,
    first_air_date: seasons[1]?.[0] ?? "",
    vote_average: 8,
    status: "Returning Series",
    seasons: Object.entries(seasons).map(([season, dates]) => ({
      id: Number(season),
      name: season === "0" ? "Specials" : `Season ${season}`,
      season_number: Number(season),
      episode_count: dates.length,
      air_date: dates[0] ?? null,
      poster_path: null,
    })),
    ...extra,
  } as TvDetails;
  tmdb.shows.set(id, { details, episodes });
  return details;
}

type Dates = Record<string, Partial<Record<"premiere" | "theatrical" | "digital", string>>>;

export function addMovie(tmdb: FakeTmdb, id: number, dates: Dates, extra: Partial<MovieDetails> = {}) {
  const types = { premiere: 1, theatrical: 3, digital: 4 };
  const results: CountryReleases[] = Object.entries(dates).map(([iso_3166_1, given]) => ({
    iso_3166_1,
    release_dates: Object.entries(given).map(([type, date]) => ({
      type: types[type as keyof typeof types],
      release_date: `${date}T00:00:00.000Z`,
    })),
  }));
  const details = {
    id,
    media_type: "movie",
    title: `Movie ${id}`,
    poster_path: "/movie.jpg",
    backdrop_path: null,
    release_date: "",
    vote_average: 7,
    status: "Released",
    release_dates: { results },
    ...extra,
  } as MovieDetails;
  tmdb.movies.set(id, details);
  return details;
}

/** `count` dates, a week apart. */
export const weekly = (from: string, count: number) =>
  Array.from({ length: count }, (_, week) => addDays(from, week * 7));

export const sameDay = (date: string, count: number) => Array.from({ length: count }, () => date);

export function createFolder() {
  const path = mkdtempSync(join(tmpdir(), "cinq-"));
  return { path, remove: () => rmSync(path, { recursive: true, force: true }) };
}
