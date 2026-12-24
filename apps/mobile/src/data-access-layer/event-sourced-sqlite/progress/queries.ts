import type { MediaDetails, MediaType } from "@cinq/tmdb";
import { mutationOptions } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { AppState } from "react-native";
import { ApiError } from "@/data-access-layer/api/errors";
import { useToday } from "@/hooks/use-today";
import { useDataSource } from "@/store/data-source-store";
import type { SqliteDb } from "../database";
import { useListsDb } from "../provider";
import { useLiveRead } from "../queries";
import { CATALOGUE_TABLES } from "./catalogue-rows";
import {
  readEpisodes,
  readIsMuted,
  readMovie,
  readMovies,
  readReadyCounts,
  readSeason,
  readSeasonRuns,
  readSeasons,
  readShow,
  readShowProgress,
} from "./progress-rows";
import { loadMissingSeasons, loadSeason, refreshCatalogue, saveOpenedTitle } from "./refresh-catalogue";
import { setEpisodeWatched, setMovieWatched, setSeasonWatched, setTitleMuted, setWatchedUpTo } from "./watched-rows";

const SHOW_TABLES = ["watchlist_items", "watched_episodes", ...CATALOGUE_TABLES];
const MOVIE_TABLES = ["watchlist_items", "watched_movies", "catalogue_titles"];

/** The shows of one list, with where you are in them. */
export function useShowProgress(listId: string) {
  const db = useListsDb();
  const today = useToday();
  return useLiveRead(
    useMemo(() => db.live(SHOW_TABLES, () => readShowProgress(db, today, listId)), [db, today, listId]),
  );
}

/** The seasons of every saved show, for the calendar. */
export function useSeasonRuns() {
  const db = useListsDb();
  const today = useToday();
  return useLiveRead(useMemo(() => db.live(SHOW_TABLES, () => readSeasonRuns(db, today)), [db, today]));
}

/** The movies of one list, or of all lists. */
export function useMovies(listId?: string) {
  const db = useListsDb();
  const today = useToday();
  return useLiveRead(useMemo(() => db.live(MOVIE_TABLES, () => readMovies(db, today, listId)), [db, today, listId]));
}

/** What you can watch now, per list. */
export function useReadyCounts() {
  const db = useListsDb();
  const today = useToday();
  return useLiveRead(
    useMemo(() => db.live([...SHOW_TABLES, "watched_movies"], () => readReadyCounts(db, today)), [db, today]),
  );
}

/** One movie that was opened or saved before; undefined until its details are on this phone. */
export function useMovie(id: number) {
  const db = useListsDb();
  const today = useToday();
  return useLiveRead(useMemo(() => db.live(MOVIE_TABLES, () => readMovie(db, id, today)), [db, id, today]));
}

/** One show that was opened or saved before, with its seasons. */
export function useShow(id: number) {
  const db = useListsDb();
  const today = useToday();
  const read = useMemo(
    () => db.live(SHOW_TABLES, () => ({ progress: readShow(db, id, today), seasons: readSeasons(db, id, today) })),
    [db, id, today],
  );
  return useLiveRead(read);
}

/** Every episode of a show that is on this phone. */
export function useShowEpisodes(id: number) {
  const db = useListsDb();
  return useLiveRead(useMemo(() => db.live(SHOW_TABLES, () => readEpisodes(db, id)), [db, id]));
}

export function useSeason(showId: number, season: number) {
  const db = useListsDb();
  const read = useMemo(
    () =>
      db.live(SHOW_TABLES, () => ({
        season: readSeason(db, showId, season),
        episodes: readEpisodes(db, showId, season),
      })),
    [db, showId, season],
  );
  return useLiveRead(read);
}

export function useIsMuted(type: MediaType, id: number) {
  const db = useListsDb();
  return useLiveRead(useMemo(() => db.live(["muted_titles"], () => readIsMuted(db, type, id)), [db, type, id]));
}

/** Keeps the dates of saved titles up to date while the app is open. Renders nothing. */
export function CatalogueRefresher() {
  const db = useListsDb();
  useEffect(() => {
    let last: Promise<void> = Promise.resolve();
    let retry: ReturnType<typeof setTimeout> | undefined;
    // One after the other: a title can be saved while the previous run is finishing.
    const refresh = () => {
      clearTimeout(retry);
      last = last.then(() => refreshCatalogue(db)).catch((error: unknown) => {
        // Without a connection the next run is when the app is opened again.
        if (!(error instanceof ApiError) || !error.isRateLimited) return;
        retry = setTimeout(refresh, (error.retryAfter ?? 60) * 1000);
      });
    };
    refresh();
    const stops = [
      db.events.subscribe(({ collections }) => {
        if (collections.has("watchlist_items")) refresh();
      }),
      useDataSource.subscribe((now, before) => {
        if (now.region !== before.region || now.revision !== before.revision) refresh();
      }),
    ];
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearTimeout(retry);
      for (const stop of stops) stop();
      appState.remove();
    };
  }, [db]);
  return null;
}

/** Puts an opened title in the catalogue, so its page reads the same tables as the watchlist. */
export function useSaveOpenedTitle(details: MediaDetails | undefined) {
  const db = useListsDb();
  useEffect(() => {
    // Offline the episodes can't be loaded; the page shows what is on this phone.
    if (details) saveOpenedTitle(db, details).catch(() => undefined);
  }, [db, details]);
}

// They write to this phone, and what they need from TMDB fails quickly without a connection.
const alwaysRun = { networkMode: "always", retry: false } as const;

const SPINNER_MS = 5000;

/** Pull-to-refresh. A long list goes on after the spinner stops: rows change as their dates come in. */
export function refreshCatalogueMutation(db: SqliteDb) {
  return mutationOptions({
    ...alwaysRun,
    mutationFn: async () => {
      const refresh = refreshCatalogue(db, { force: true });
      const spinner = new Promise<void>((resolve) => setTimeout(resolve, SPINNER_MS));
      await Promise.race([refresh, spinner]);
    },
  });
}

export function loadSeasonMutation(db: SqliteDb) {
  return mutationOptions({
    ...alwaysRun,
    mutationFn: (input: { showId: number; season: number }) => loadSeason({ db, ...input }),
  });
}

interface EpisodeInput {
  showId: number;
  season: number;
  episode: number;
}

export function setEpisodeWatchedMutation(db: SqliteDb) {
  return mutationOptions({
    ...alwaysRun,
    mutationFn: (input: EpisodeInput & { watched: boolean }) => setEpisodeWatched({ db, ...input }),
  });
}

/** Marks an episode and everything that came out before it. */
export function setWatchedUpToMutation(db: SqliteDb) {
  return mutationOptions({
    ...alwaysRun,
    mutationFn: async (input: EpisodeInput & { today: string }) => {
      await loadMissingSeasons(db, input.showId);
      await setWatchedUpTo({ db, ...input });
      // Also when TMDB says that it isn't out yet: this is the one that was ticked.
      await setEpisodeWatched({ db, ...input, watched: true });
    },
  });
}

export function setSeasonWatchedMutation(db: SqliteDb) {
  return mutationOptions({
    ...alwaysRun,
    mutationFn: async (input: { showId: number; season: number; today: string; watched: boolean }) => {
      if (input.watched && readSeason(db, input.showId, input.season)?.is_loaded === 0) {
        await loadSeason({ db, ...input });
      }
      await setSeasonWatched({ db, ...input });
    },
  });
}

export function setMovieWatchedMutation(db: SqliteDb) {
  return mutationOptions({
    ...alwaysRun,
    mutationFn: (input: { id: number; watched: boolean }) => setMovieWatched({ db, ...input }),
  });
}

export function setTitleMutedMutation(db: SqliteDb) {
  return mutationOptions({
    ...alwaysRun,
    mutationFn: (input: { type: MediaType; id: number; muted: boolean }) => setTitleMuted({ db, ...input }),
  });
}
