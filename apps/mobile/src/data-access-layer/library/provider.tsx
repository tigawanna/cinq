import { useLiveQuery } from "@tanstack/react-db";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createLibraryCollections, type LibraryCollections } from "./database/collections";
import type { LibraryDb } from "./database/database";
import { openLibrary, reopenLibrary, type Reopening } from "./database/open-library";
import {
  type Library,
  toItems,
  toLists,
  toListStatus,
  toMuted,
  toNames,
  toSeasons,
  toSharing,
  toTitles,
  toWatchedEpisodes,
  toWatchedMovies,
} from "./library";
import { groupByTitle, SavedTitlesContext } from "./saved-titles";
import { toSettings, type Settings } from "./settings/settings-rows";

interface OpenLibrary {
  db: LibraryDb;
  collections: LibraryCollections;
  /** Starts all screens again, on the library as it is for another account. */
  reopen: (how: Reopening) => void;
}

const OpenLibraryContext = createContext<OpenLibrary | null>(null);
const LibraryContext = createContext<Library | null>(null);
const SettingsContext = createContext<Settings | null>(null);

interface LibraryProviderProps {
  children: ReactNode;
  /** Shown while the library is opening. */
  fallback: ReactNode;
  /** Shown when the library can't be opened. */
  errorFallback: (props: { error: Error; retry: () => void }) => ReactNode;
}

const toError = (error: unknown) => (error instanceof Error ? error : new Error(String(error)));

/** Opens the library and renders `children` as soon as everything in it can be read. */
export function LibraryProvider({ children, fallback, errorFallback }: LibraryProviderProps) {
  // A new one each time it has to be opened.
  const [attempt, setAttempt] = useState<{ how?: Reopening }>({});
  const [open, setOpen] = useState<OpenLibrary | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isOver = false;
    let collections: LibraryCollections | undefined;
    // Screens are gone by now: this runs after the fallback took their place.
    (attempt.how ? reopenLibrary(attempt.how) : openLibrary())
      .then(async (db) => {
        if (isOver) return;
        collections = createLibraryCollections(db);
        await Promise.all(Object.values(collections).map((collection) => collection.preload()));
        const reopen = (how: Reopening) => {
          setOpen(null);
          setAttempt({ how });
        };
        if (!isOver) setOpen({ db, collections, reopen });
      })
      .catch((reason: unknown) => {
        if (!isOver) setError(toError(reason));
      });
    return () => {
      isOver = true;
      setOpen(null);
      setError(null);
      for (const collection of Object.values(collections ?? {})) void collection.cleanup();
    };
  }, [attempt]);

  if (error) return errorFallback({ error, retry: () => setAttempt({}) });
  if (!open) return fallback;
  return (
    <OpenLibraryContext value={open}>
      <LibraryReader collections={open.collections}>{children}</LibraryReader>
    </OpenLibraryContext>
  );
}

/**
 * Reads everything once, above all screens: nearly every screen and every poster needs most of it,
 * and this way none of them has to wait for it.
 */
function LibraryReader({ collections, children }: { collections: LibraryCollections; children: ReactNode }) {
  const lists = useLiveQuery(collections.lists).data;
  const itemRows = useLiveQuery(collections.list_items).data;
  const episodes = useLiveQuery(collections.watched_episodes).data;
  const movies = useLiveQuery(collections.watched_movies).data;
  const mutedRows = useLiveQuery(collections.muted_titles).data;
  const titleRows = useLiveQuery(collections.catalogue_titles).data;
  const seasonRows = useLiveQuery(collections.catalogue_seasons).data;
  const settingsRows = useLiveQuery(collections.settings).data;

  // One by one, so that a watched episode doesn't make the lists look changed.
  const ownLists = useMemo(() => toLists(lists), [lists]);
  const sharing = useMemo(() => toSharing(lists), [lists]);
  const items = useMemo(() => toItems(itemRows), [itemRows]);
  const watchedEpisodes = useMemo(() => toWatchedEpisodes(episodes), [episodes]);
  const watchedMovies = useMemo(() => toWatchedMovies(movies), [movies]);
  const listStatus = useMemo(() => toListStatus(itemRows), [itemRows]);
  const muted = useMemo(() => toMuted(mutedRows), [mutedRows]);
  const names = useMemo(() => toNames(titleRows), [titleRows]);
  const titles = useMemo(() => toTitles(titleRows), [titleRows]);
  const seasons = useMemo(() => toSeasons(seasonRows), [seasonRows]);

  const library = useMemo<Library>(
    () => ({ lists: ownLists, sharing, items, listStatus, watchedEpisodes, watchedMovies, muted, names, titles, seasons }),
    [ownLists, sharing, items, listStatus, watchedEpisodes, watchedMovies, muted, names, titles, seasons],
  );
  const settings = useMemo(() => toSettings(settingsRows), [settingsRows]);
  const saved = useMemo(() => groupByTitle(items), [items]);

  return (
    <LibraryContext value={library}>
      <SettingsContext value={settings}>
        <SavedTitlesContext value={saved}>{children}</SavedTitlesContext>
      </SettingsContext>
    </LibraryContext>
  );
}

/** Everything the user did and what TMDB says about it. Renders again when any of it changes. */
export function useLibrary(): Library {
  const library = useContext(LibraryContext);
  if (!library) throw new Error("useLibrary must be used within a LibraryProvider");
  return library;
}

/** What was chosen in Settings, for this phone. */
export function useSettings(): Settings {
  const settings = useContext(SettingsContext);
  if (!settings) throw new Error("useSettings must be used within a LibraryProvider");
  return settings;
}

function useOpenLibrary() {
  const open = useContext(OpenLibraryContext);
  if (!open) throw new Error("The library is only open within a LibraryProvider");
  return open;
}

/** For writing. Always the same one. */
export const useLibraryDb = (): LibraryDb => useOpenLibrary().db;

/** For lists of another account, see `Reopening`. */
export const useReopenLibrary = () => useOpenLibrary().reopen;

/** The tables themselves, for a `useLiveQuery` on rows that `useLibrary` leaves out. */
export const useLibraryCollections = (): LibraryCollections => useOpenLibrary().collections;
