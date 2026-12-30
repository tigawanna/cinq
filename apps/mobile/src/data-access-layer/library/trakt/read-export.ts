import { strFromU8, unzipSync } from "fflate";
import { z } from "zod";
import { t } from "@/locales/text";
import { BackupError, type LibraryData } from "../backup/format";
import { DEFAULT_LIST_ID, MAX_LIST_NAME, watchlistKey, type WatchlistItem } from "../lists";
import { episodeKey } from "../progress/keys";

/**
 * What Trakt knows about someone, as JSON files in the shape of Trakt's API, with TMDB ids. They come
 * from the API itself (`api.ts`) or from the ZIP that people download from Trakt (Settings, Data).
 * Trakt doesn't document the ZIP. Its names and fields are the ones that several open source importers
 * read, see "Import from Trakt" in PLAN.md. So a row that looks different is counted and left out, and
 * never stops the rest.
 */

/** Shows you started, because Cinq only follows shows that are in a list. */
export const WATCHING_LIST_ID = "trakt-watching";
const FAVORITES_LIST_ID = "trakt-favorites";

const FILES = {
  watchlist: /^lists-watchlist(-\d+)?\.json$/,
  favorites: /^lists-favorites(-\d+)?\.json$/,
  lists: /^lists-lists\.json$/,
  /** `lists-list-<Trakt id>-<slug>.json` */
  list: /^lists-list-(\d+)-.*\.json$/,
  /** One row per time something was watched. Split in parts when it is long. */
  history: /^watched-history(-\d+)?\.json$/,
  movies: /^watched-movies(-\d+)?\.json$/,
  shows: /^watched-shows(-\d+)?\.json$/,
  dropped: /^hidden-progress-watched(-\d+)?\.json$/,
};
/** No real library comes near this. It stops a file that was made to fill the memory. */
const MAX_UNPACKED_BYTES = 300 * 1024 * 1024;

const time = z.iso.datetime({ offset: true }).transform((text) => Math.max(0, Date.parse(text)));
const number = z.number().int().nonnegative();
const title = z.object({
  title: z.string().nullish(),
  ids: z.object({ tmdb: z.number().int().positive().nullish() }),
  aired_episodes: number.nullish(),
  status: z.string().nullish(),
});
const historyRow = z.object({
  watched_at: time,
  movie: title.optional(),
  show: title.optional(),
  episode: z.object({ season: number, number }).optional(),
});
const watchedMovieRow = z.object({ last_watched_at: time, movie: title });
/** A season or an episode in a list has its show with it. */
const listRow = z.object({ listed_at: time.optional(), movie: title.optional(), show: title.optional() });
const listInfo = z.object({
  name: z.string().trim().min(1),
  created_at: time.optional(),
  ids: z.object({ trakt: number }),
});

export interface TraktExport {
  data: LibraryData;
  /** Rows we couldn't use, mostly titles that TMDB doesn't have. */
  skipped: number;
}

const NOT_TRAKT = t("trakt.notAnExport");

function unpack(zip: Uint8Array): Map<string, unknown> {
  const files = new Map<string, unknown>();
  const patterns = Object.values(FILES);
  const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
  let bytes = 0;
  let unpacked: Record<string, Uint8Array>;
  try {
    unpacked = unzipSync(zip, {
      filter: ({ name, originalSize }) => {
        if (!patterns.some((pattern) => pattern.test(nameOf(name)))) return false;
        bytes += originalSize;
        if (bytes > MAX_UNPACKED_BYTES) throw new Error("Too large");
        return true;
      },
    });
  } catch {
    throw new BackupError(NOT_TRAKT);
  }
  try {
    for (const [path, content] of Object.entries(unpacked)) files.set(nameOf(path), JSON.parse(strFromU8(content)));
  } catch {
    throw new BackupError(t("trakt.exportDamaged"));
  }
  if (files.size === 0) throw new BackupError(NOT_TRAKT);
  return files;
}

export const readTraktExport = (zip: Uint8Array, now = Date.now()) => readTraktFiles(unpack(zip), now);

export function readTraktFiles(files: ReadonlyMap<string, unknown>, now = Date.now()): TraktExport {
  let skipped = 0;

  /** The valid rows of all files with such a name. */
  function* rows<T>(pattern: RegExp, schema: z.ZodType<T>): Generator<T> {
    for (const [name, content] of files) {
      if (!pattern.test(name) || !Array.isArray(content)) continue;
      for (const row of content) {
        const parsed = schema.safeParse(row);
        if (parsed.success) yield parsed.data;
        else skipped += 1;
      }
    }
  }

  const lists = new Map<string, LibraryData["lists"][number]>();
  const items = new Map<string, WatchlistItem>();
  const addItem = (list_id: string, media_type: "movie" | "tv", from: z.infer<typeof title>, added_at: number) => {
    const id = from.ids.tmdb;
    if (!id) return void (skipped += 1);
    const key = watchlistKey(media_type, id, list_id);
    // TMDB fills in the rest when Cinq asks it for the dates.
    const later = { poster_path: null, backdrop_path: null, release_date: null, vote_average: null };
    if (!items.has(key)) items.set(key, { key, list_id, id, media_type, title: from.title ?? t("common.untitled"), ...later, added_at });
  };
  const addList = (id: string, name: string, pattern: RegExp, created_at = now) => {
    const before = items.size;
    for (const { listed_at = now, movie, show } of rows(pattern, listRow)) {
      if (movie) addItem(id, "movie", movie, listed_at);
      else if (show) addItem(id, "tv", show, listed_at);
      // A person.
      else skipped += 1;
    }
    if (items.size > before) lists.set(id, { id, name: name.slice(0, MAX_LIST_NAME), created_at });
  };

  addList(DEFAULT_LIST_ID, t("trakt.watchlist"), FILES.watchlist, 0);
  addList(FAVORITES_LIST_ID, t("trakt.favorites"), FILES.favorites);
  const names = new Map([...rows(FILES.lists, listInfo)].map((list) => [String(list.ids.trakt), list]));
  for (const name of files.keys()) {
    const id = FILES.list.exec(name)?.[1];
    if (!id) continue;
    const info = names.get(id);
    addList(`trakt-${id}`, info?.name ?? t("trakt.traktList"), new RegExp(`^lists-list-${id}-.*\\.json$`), info?.created_at);
  }

  // Watched twice: the last time counts, as on Trakt.
  const movies = new Map<number, number>();
  const watchMovie = (movie: z.infer<typeof title>, at: number) => {
    const id = movie.ids.tmdb;
    if (id) movies.set(id, Math.max(at, movies.get(id) ?? 0));
    else skipped += 1;
  };
  const episodes = new Map<string, LibraryData["watched_episodes"][number]>();
  const shows = new Map<number, { show: z.infer<typeof title>; seen: number; last: number }>();
  for (const { watched_at, movie, show, episode } of rows(FILES.history, historyRow)) {
    if (movie) watchMovie(movie, watched_at);
    else if (show?.ids.tmdb && episode) {
      const show_id = show.ids.tmdb;
      const key = episodeKey(show_id, episode.season, episode.number);
      const known = episodes.get(key);
      const started = shows.get(show_id) ?? { show, seen: 0, last: 0 };
      // Specials don't count as aired episodes.
      if (!known && episode.season > 0) started.seen += 1;
      started.last = Math.max(started.last, watched_at);
      shows.set(show_id, started);
      const last = Math.max(watched_at, known?.watched_at ?? 0);
      episodes.set(key, { show_id, season: episode.season, episode: episode.number, watched_at: last });
    } else skipped += 1;
  }
  // The same movies again. Only counts for those without a history.
  const inHistory = new Set(movies.keys());
  for (const { movie, last_watched_at } of rows(FILES.movies, watchedMovieRow)) {
    if (!movie.ids.tmdb || !inHistory.has(movie.ids.tmdb)) watchMovie(movie, last_watched_at);
  }

  const dropped = new Set([...rows(FILES.dropped, z.object({ show: title.optional() }))].map((row) => row.show?.ids.tmdb));
  const details = new Map([...rows(FILES.shows, z.object({ show: title }))].map(({ show }) => [show.ids.tmdb, show]));
  const before = items.size;
  for (const [id, { show, seen, last }] of shows) {
    const { aired_episodes: aired = show.aired_episodes, status } = details.get(id) ?? show;
    if (!dropped.has(id) && isFollowed({ seen, last, aired, status, now })) {
      addItem(WATCHING_LIST_ID, "tv", show, last);
    }
  }
  if (items.size > before) lists.set(WATCHING_LIST_ID, { id: WATCHING_LIST_ID, name: t("trakt.watching"), created_at: now });

  return {
    data: {
      lists: [...lists.values()],
      items: [...items.values()],
      watched_episodes: [...episodes.values()],
      watched_movies: [...movies].map(([id, watched_at]) => ({ id, watched_at })),
      muted_titles: [],
    },
    skipped,
  };
}

const TWO_YEARS = 2 * 365 * 24 * 3_600_000;

interface StartedShow {
  seen: number;
  last: number;
  aired?: number | null;
  status?: string | null;
  now: number;
}

/**
 * Shows with episodes left, and the others when they will come back. Where Trakt doesn't say that,
 * they are followed when they were watched in the last two years.
 */
function isFollowed({ seen, last, aired, status, now }: StartedShow) {
  if (aired === undefined || aired === null || seen < aired) return true;
  return status ? status !== "ended" && status !== "canceled" : last > now - TWO_YEARS;
}
