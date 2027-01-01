import type { MediaDetails, MediaType } from "@cinq/tmdb";
import { mutationOptions } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { AppState } from "react-native";
import { ApiError } from "@/data-access-layer/api/errors";
import { useToday } from "@/hooks/use-today";
import { useDataSource } from "@/store/data-source-store";
import type { LibraryDb } from "../database/database";
import { useLibrary, useLibraryDb } from "../provider";
import { useRegion } from "../settings/queries";
import { onDevice } from "../watchlist-queries";
import { readKnownSeasons } from "./catalogue-rows";
import { titleKey } from "./keys";
import {
  readAnnouncedSeasons,
  readEpisodes,
  readMovie,
  readMovies,
  readListCounts,
  readSeason,
  readSeasonRuns,
  readSeasons,
  readShow,
  readShowProgress,
} from "./progress-rows";
import { loadMissingSeasons, loadSeason, refreshCatalogue, saveOpenedTitle } from "./refresh-catalogue";
import { readTrackedMovies, readTrackedShows } from "./tracked";
import { setEpisodeWatched, setMovieWatched, setSeasonWatched, setTitleMuted, setWatchedUpTo } from "./watched-rows";

/** The shows of one list, with where you are in them. */
export function useShowProgress(listId: string) {
  const library = useLibrary();
  const today = useToday();
  return useMemo(() => readShowProgress(library, today, listId), [library, today, listId]);
}

/** What you watched, the last one first. */
export function useTrackedShows() {
  const library = useLibrary();
  return useMemo(() => readTrackedShows(library), [library]);
}

export function useTrackedMovies() {
  const library = useLibrary();
  return useMemo(() => readTrackedMovies(library), [library]);
}

/** Where you are in one show. Undefined until its details are on this phone. */
export function useProgressOf(showId: number) {
  const library = useLibrary();
  const today = useToday();
  return useMemo(() => readShow(library, showId, today), [library, showId, today]);
}

/** The seasons of the shows in your lists and those you are in the middle of, for the calendar. */
export function useSeasonRuns() {
  const library = useLibrary();
  const today = useToday();
  return useMemo(() => readSeasonRuns(library, today), [library, today]);
}

/** The seasons that will come but have no date yet, for the calendar. */
export function useAnnouncedSeasons() {
  const library = useLibrary();
  return useMemo(() => readAnnouncedSeasons(library), [library]);
}

/** The movies of one list, or of all lists. */
export function useMovies(listId?: string) {
  const library = useLibrary();
  const today = useToday();
  return useMemo(() => readMovies(library, today, listId), [library, today, listId]);
}

/** What you can watch now and what you are done with, per list. */
export function useListCounts() {
  const library = useLibrary();
  const today = useToday();
  return useMemo(() => readListCounts(library, today), [library, today]);
}

/** One movie that was opened or saved before; undefined until its details are on this phone. */
export function useMovie(id: number) {
  const library = useLibrary();
  const today = useToday();
  return useMemo(() => readMovie(library, id, today), [library, id, today]);
}

/** One show that was opened or saved before, with its seasons. */
export function useShow(id: number) {
  const library = useLibrary();
  const today = useToday();
  return useMemo(
    () => ({ progress: readShow(library, id, today), seasons: readSeasons(library, id, today) }),
    [library, id, today],
  );
}

/** Every episode of a show that is on this phone. */
export function useShowEpisodes(id: number) {
  const library = useLibrary();
  return useMemo(() => readEpisodes(library, id), [library, id]);
}

export function useSeason(showId: number, season: number) {
  const library = useLibrary();
  return useMemo(
    () => ({ season: readSeason(library, showId, season), episodes: readEpisodes(library, showId, season) }),
    [library, showId, season],
  );
}

export const useIsMuted = (type: MediaType, id: number) => useLibrary().muted.has(titleKey(type, id));

/** Keeps the dates of your lists and of what you track up to date while the app is open. Renders nothing. */
export function CatalogueRefresher() {
  const db = useLibraryDb();
  const { items, watchedEpisodes, watchedMovies } = useLibrary();
  const tracked = watchedEpisodes.size + watchedMovies.size;
  const region = useRegion();
  const refreshRef = useRef<() => void>(undefined);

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
    refreshRef.current = refresh;
    const stop = useDataSource.subscribe((now, before) => {
      if (now.revision !== before.revision) refresh();
    });
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearTimeout(retry);
      stop();
      appState.remove();
    };
  }, [db]);

  // At the start, when a title was saved or tracked, and when another country was chosen. Below the effect above, which sets the ref.
  useEffect(() => refreshRef.current?.(), [db, items, tracked, region]);
  return null;
}

/** Puts an opened title in the catalogue, so its page reads the same tables as the watchlist. */
export function useSaveOpenedTitle(details: MediaDetails | undefined) {
  const db = useLibraryDb();
  useEffect(() => {
    // Offline the episodes can't be loaded; the page shows what is on this phone.
    if (details) saveOpenedTitle(db, details).catch(() => undefined);
  }, [db, details]);
}

// They ask TMDB first, which fails quickly without a connection. So they are not in the scope of
// `onDevice`, where the next tap would wait for that.
const alwaysRun = { networkMode: "always", retry: false } as const;

const SPINNER_MS = 5000;

/** Pull-to-refresh. A long list goes on after the spinner stops: rows change as their dates come in. */
export function refreshCatalogueMutation(db: LibraryDb) {
  return mutationOptions({
    ...alwaysRun,
    mutationFn: async () => {
      const refresh = refreshCatalogue(db, { force: true });
      const spinner = new Promise<void>((resolve) => setTimeout(resolve, SPINNER_MS));
      await Promise.race([refresh, spinner]);
    },
  });
}

export function loadSeasonMutation(db: LibraryDb) {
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

export function setEpisodeWatchedMutation(db: LibraryDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: EpisodeInput & { watched: boolean }) => setEpisodeWatched({ db, ...input }),
  });
}

/** Marks an episode and everything that came out before it. */
export function setWatchedUpToMutation(db: LibraryDb) {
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

export function setSeasonWatchedMutation(db: LibraryDb) {
  return mutationOptions({
    ...alwaysRun,
    mutationFn: async (input: { showId: number; season: number; today: string; watched: boolean }) => {
      if (input.watched) {
        const seasons = await readKnownSeasons(db, input.showId);
        const isMissing = seasons.some((row) => row.season === input.season && !row.is_loaded);
        if (isMissing) await loadSeason({ db, ...input });
      }
      await setSeasonWatched({ db, ...input });
    },
  });
}

export function setMovieWatchedMutation(db: LibraryDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { id: number; watched: boolean }) => setMovieWatched({ db, ...input }),
  });
}

export function setTitleMutedMutation(db: LibraryDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { type: MediaType; id: number; muted: boolean }) => setTitleMuted({ db, ...input }),
  });
}
