import { z } from "zod";
import { t } from "@/locales/text";
import { DEFAULT_LIST_ID, watchlistKey, type WatchlistData } from "../lists";

/**
 * The export file: plain JSON holding the lists, their titles and what was watched. Importing only
 * adds what is missing, so files from two phones can be combined in any order.
 */

const FORMAT = "cinq-watchlist";
/** Version 1 had no `lists`: everything was in the default list. Version 2 had nothing about watching. */
const VERSION = 3;

const listSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1),
  created_at: z.number(),
});

const itemSchema = z.object({
  list_id: z.string().min(1).max(64),
  id: z.number().int().positive(),
  media_type: z.enum(["movie", "tv"]),
  title: z.string(),
  poster_path: z.string().nullable(),
  backdrop_path: z.string().nullable(),
  release_date: z.string().nullable(),
  vote_average: z.number().nullable(),
  added_at: z.number(),
});

const time = z.number().int().nonnegative();
const tmdbId = z.number().int().positive();
const number = z.number().int().nonnegative();
const watchedEpisodeSchema = z.object({ show_id: tmdbId, season: number, episode: number, watched_at: time });
const watchedMovieSchema = z.object({ id: tmdbId, watched_at: time });
const nameSchema = z.object({ id: tmdbId, media_type: z.enum(["movie", "tv"]), title: z.string().min(1) });
const mutedTitleSchema = z.object({ id: tmdbId, media_type: z.enum(["movie", "tv"]), muted_at: time });

/** What something is called that was watched, and may be in no list. */
export type TitleName = z.infer<typeof nameSchema>;

/** What the user did with titles. The keys are left out: they follow from the rest. */
export interface ProgressData {
  watched_episodes: z.infer<typeof watchedEpisodeSchema>[];
  watched_movies: z.infer<typeof watchedMovieSchema>[];
  muted_titles: z.infer<typeof mutedTitleSchema>[];
  /** So that what was watched has a name before TMDB is asked about it. */
  names?: TitleName[];
}

export type LibraryData = WatchlistData & ProgressData;

const backupSchema = z.object({
  format: z.literal(FORMAT),
  version: z.number().int(),
  exported_at: z.string(),
  lists: z.array(z.unknown()).default([]),
  items: z.array(z.unknown()),
  watched_episodes: z.array(z.unknown()).default([]),
  watched_movies: z.array(z.unknown()).default([]),
  muted_titles: z.array(z.unknown()).default([]),
  names: z.array(z.unknown()).default([]),
});

/** The message is safe to show to the user. */
export class BackupError extends Error {}

export function serializeBackup(
  { lists, items, watched_episodes = [], watched_movies = [], muted_titles = [], names = [] }: WatchlistData & Partial<ProgressData>,
  now = new Date(),
): string {
  return JSON.stringify(
    {
      format: FORMAT,
      version: VERSION,
      exported_at: now.toISOString(),
      lists: lists.map((list) => listSchema.parse(list)),
      items: items.map((item) => itemSchema.parse(item)),
      watched_episodes: watched_episodes.map((row) => watchedEpisodeSchema.parse(row)),
      watched_movies: watched_movies.map((row) => watchedMovieSchema.parse(row)),
      muted_titles: muted_titles.map((row) => mutedTitleSchema.parse(row)),
      names: names.map((row) => nameSchema.parse(row)),
    },
    null,
    2,
  );
}

export function parseBackup(text: string): LibraryData {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new BackupError(t("backup.notWatchlistFile"));
  }
  const backup = backupSchema.safeParse(json);
  if (!backup.success) throw new BackupError(t("backup.notWatchlistFile"));
  if (backup.data.version > VERSION) {
    throw new BackupError(t("backup.newerVersion"));
  }
  // All or nothing: a damaged file should say so, not lose titles quietly.
  const lists = z.array(listSchema).safeParse(backup.data.lists);
  const items = z.array(itemSchema).safeParse(backup.data.items);
  const watchedEpisodes = z.array(watchedEpisodeSchema).safeParse(backup.data.watched_episodes);
  const watchedMovies = z.array(watchedMovieSchema).safeParse(backup.data.watched_movies);
  const mutedTitles = z.array(mutedTitleSchema).safeParse(backup.data.muted_titles);
  const names = z.array(nameSchema).safeParse(backup.data.names);
  const isProgressValid = watchedEpisodes.success && watchedMovies.success && mutedTitles.success;
  if (!lists.success || !items.success || !isProgressValid || !names.success) throw new BackupError(t("backup.thisWatchlistFileIsDamaged"));
  const known = new Set([DEFAULT_LIST_ID, ...lists.data.map((list) => list.id)]);
  if (items.data.some((item) => !known.has(item.list_id))) {
    throw new BackupError(t("backup.thisWatchlistFileIsDamaged"));
  }
  return {
    lists: lists.data,
    items: items.data.map((item) => ({
      ...item,
      key: watchlistKey(item.media_type, item.id, item.list_id),
    })),
    watched_episodes: watchedEpisodes.data,
    watched_movies: watchedMovies.data,
    muted_titles: mutedTitles.data,
    names: names.data,
  };
}
