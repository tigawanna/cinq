import { app } from "@cinq/db/jazz";
import { JazzProvider, useAll, useDb, useJazzSession } from "jazz-tools/expo";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useOwnSettings } from "@/store/own-settings-store";
import { startSession, useOpenSession, type LibraryDb } from "./jazz";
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
import { toSettings, type Settings } from "./settings/settings-rows";

/** What is on the phone shows at once. By default Jazz waits up to 5 seconds for the server. */
const ON_PHONE = { tier: "local-first" } as const;

const LibraryContext = createContext<Library | null>(null);
const SettingsContext = createContext<Settings | null>(null);
const LibraryDbContext = createContext<LibraryDb | null>(null);

interface LibraryProviderProps {
  children: ReactNode;
  /** Shown while Jazz is opening. */
  fallback: ReactNode;
  /** Shown when the library can't be opened. */
  errorFallback: (props: { error: Error; retry: () => void }) => ReactNode;
  /** Shown when the server no longer knows who was signed in. */
  signedOut: ReactNode;
}

/** Opens Jazz and renders `children` as soon as everything in it can be read. */
export function LibraryProvider({ children, fallback, errorFallback, signedOut }: LibraryProviderProps) {
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((count) => count + 1);
  const { session, opened } = useOpenSession();
  useEffect(() => void startSession(), []);
  if (!session) return fallback;
  return (
    // Another account is another app: nothing on screen may stay.
    <JazzProvider key={opened} session={session} loading={fallback} error={errorFallback} signedOut={signedOut}>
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
  const lists = useAll(useMemo(() => ownLists(account), [account]), ON_PHONE);
  const watchedSeasons = useAll(app.watched_seasons, ON_PHONE);
  const oldEpisodes = useAll(app.watched_episodes, ON_PHONE);
  const movies = useAll(app.watched_movies, ON_PHONE);
  const muted = useAll(app.muted_titles, ON_PHONE);
  const titles = useAll(app.catalogue_titles, ON_PHONE);
  const seasons = useAll(app.catalogue_seasons, ON_PHONE);
  const settingsRows = useAll(app.settings, ON_PHONE);
  const phone = useOwnSettings((s) => s.phone);

  // One by one, so that a watched episode doesn't make the lists look changed.
  const listsAndItems = useMemo(() => lists.data && toListsAndItems(lists.data), [lists.data]);
  const watchedEpisodes = useMemo(
    () => watchedSeasons.data && oldEpisodes.data && toWatchedEpisodes(watchedSeasons.data, oldEpisodes.data),
    [watchedSeasons.data, oldEpisodes.data],
  );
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
  const settings = useMemo(() => settingsRows.data && toSettings(settingsRows.data, phone), [settingsRows.data, phone]);
  const items = listsAndItems?.items;
  const saved = useMemo(() => groupByTitle(items ?? []), [items]);
  const libraryDb = useMemo(() => ({ db, account }), [db, account]);

  const error = [lists, watchedSeasons, oldEpisodes, movies, muted, titles, seasons, settingsRows].find((result) => result.error)?.error;
  if (error) return errorFallback(error);
  if (!library || !settings) return fallback;
  return (
    <LibraryDbContext value={libraryDb}>
      <LibraryContext value={library}>
        <SettingsContext value={settings}>
          <SavedTitlesContext value={saved}>{children}</SavedTitlesContext>
        </SettingsContext>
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

/** What was chosen in Settings, for this phone. */
export function useSettings(): Settings {
  const settings = useContext(SettingsContext);
  if (!settings) throw new Error("useSettings must be used within a LibraryProvider");
  return settings;
}

/** For writing. Stays the same while the same person uses the app. */
export function useLibraryDb(): LibraryDb {
  const db = useContext(LibraryDbContext);
  if (!db) throw new Error("useLibraryDb must be used within a LibraryProvider");
  return db;
}
