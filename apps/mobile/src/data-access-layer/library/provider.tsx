import { app } from "@cinq/db/jazz";
import { JazzProvider, useAll, useDb, useJazzSession } from "jazz-tools/expo";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { jazzSession, type LibraryDb } from "./jazz";
import {
  ownLists,
  toListsAndItems,
  toMuted,
  toSeasons,
  toTitles,
  toWatchedEpisodes,
  toWatchedMovies,
  type Library,
} from "./library";
import { groupByTitle, SavedTitlesContext } from "./saved-titles";

const LibraryContext = createContext<Library | null>(null);
const LibraryDbContext = createContext<LibraryDb | null>(null);

interface LibraryProviderProps {
  children: ReactNode;
  /** Shown while Jazz is opening. */
  fallback: ReactNode;
  /** Shown when the library can't be opened. */
  errorFallback: (props: { error: Error; retry: () => void }) => ReactNode;
}

/** Opens Jazz and renders `children` as soon as everything in it can be read. */
export function LibraryProvider({ children, fallback, errorFallback }: LibraryProviderProps) {
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((count) => count + 1);
  return (
    <JazzProvider session={jazzSession()} loading={fallback} error={errorFallback}>
      <LibraryReader key={attempt} fallback={fallback} errorFallback={(error) => errorFallback({ error, retry })}>
        {children}
      </LibraryReader>
    </JazzProvider>
  );
}

interface LibraryReaderProps {
  children: ReactNode;
  fallback: ReactNode;
  errorFallback: (error: Error) => ReactNode;
}

/**
 * Reads everything once, above all screens: nearly every screen and every poster needs most of it,
 * and this way none of them has to wait for it.
 */
function LibraryReader({ children, fallback, errorFallback }: LibraryReaderProps) {
  const db = useDb();
  const account = useJazzSession().user?.accountId ?? "";
  const lists = useAll(useMemo(() => ownLists(account), [account]));
  const episodes = useAll(app.watched_episodes);
  const movies = useAll(app.watched_movies);
  const muted = useAll(app.muted_titles);
  const titles = useAll(app.catalogue_titles);
  const seasons = useAll(app.catalogue_seasons);

  // One by one, so that a watched episode doesn't make the lists look changed.
  const listsAndItems = useMemo(() => lists.data && toListsAndItems(lists.data), [lists.data]);
  const watchedEpisodes = useMemo(() => episodes.data && toWatchedEpisodes(episodes.data), [episodes.data]);
  const watchedMovies = useMemo(() => movies.data && toWatchedMovies(movies.data), [movies.data]);
  const mutedTitles = useMemo(() => muted.data && toMuted(muted.data), [muted.data]);
  const titleFacts = useMemo(() => titles.data && toTitles(titles.data), [titles.data]);
  const showSeasons = useMemo(() => seasons.data && toSeasons(seasons.data), [seasons.data]);

  const library = useMemo<Library | null>(() => {
    if (!listsAndItems || !watchedEpisodes || !watchedMovies || !mutedTitles || !titleFacts || !showSeasons) return null;
    return {
      ...listsAndItems,
      watchedEpisodes,
      watchedMovies,
      muted: mutedTitles,
      titles: titleFacts,
      seasons: showSeasons,
    };
  }, [listsAndItems, watchedEpisodes, watchedMovies, mutedTitles, titleFacts, showSeasons]);
  const items = listsAndItems?.items;
  const saved = useMemo(() => groupByTitle(items ?? []), [items]);
  const libraryDb = useMemo(() => ({ db, account }), [db, account]);

  const error = [lists, episodes, movies, muted, titles, seasons].find((result) => result.error)?.error;
  if (error) return errorFallback(error);
  if (!library) return fallback;
  return (
    <LibraryDbContext value={libraryDb}>
      <LibraryContext value={library}>
        <SavedTitlesContext value={saved}>{children}</SavedTitlesContext>
      </LibraryContext>
    </LibraryDbContext>
  );
}

/** Everything the user did and what TMDB says about it. Renders again when any of it changes. */
export function useLibrary(): Library {
  const library = useContext(LibraryContext);
  if (!library) throw new Error("useLibrary must be used within a LibraryProvider");
  return library;
}

/** For writing. Stays the same while the same person uses the app. */
export function useLibraryDb(): LibraryDb {
  const db = useContext(LibraryDbContext);
  if (!db) throw new Error("useLibraryDb must be used within a LibraryProvider");
  return db;
}
