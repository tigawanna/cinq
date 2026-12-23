import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ensureDb, type LibraryCollections } from "./local-library-db";

const LocalLibraryContext = createContext<LibraryCollections | null>(null);

interface LocalLibraryProviderProps {
  children: ReactNode;
  /** Shown while the browser database is opening. */
  fallback: ReactNode;
}

/**
 * Opens the local library once and renders `children` only when it is ready.
 * If it can't be opened, throws to the nearest error page, whose retry
 * remounts this and tries again.
 */
export function LocalLibraryProvider({ children, fallback }: LocalLibraryProviderProps) {
  const [library, setLibrary] = useState<LibraryCollections | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    ensureDb().then(
      (opened) => {
        if (!cancelled) setLibrary(opened);
      },
      (reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason : new Error(String(reason)));
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) throw error;
  if (!library) return fallback;
  return <LocalLibraryContext value={library}>{children}</LocalLibraryContext>;
}

/** The open favorites and watchlist collections. Throws outside a {@link LocalLibraryProvider}. */
export function useLocalLibrary(): LibraryCollections {
  const library = useContext(LocalLibraryContext);
  if (!library) throw new Error("useLocalLibrary must be used within a LocalLibraryProvider");
  return library;
}
