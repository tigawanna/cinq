import { useEnsureDb } from "event-sourced-collection/react";
import { createContext, useContext, useState, type ReactNode } from "react";
import { db as dbProxy, ensureDb, type AppDb } from "./collection";

export const EventSourcedDbContext = createContext<AppDb | null>(null);

interface EventSourcedDbProviderProps {
  children: ReactNode;
  /** Shown while SQLite is opening. */
  fallback: ReactNode;
  /** Shown when the database can't be opened. */
  errorFallback: (props: { error: Error; retry: () => void }) => ReactNode;
}

/**
 * Opens the event-sourced DB once and renders `children` only when it is ready,
 * so nothing below has to open it or handle it being closed.
 */
export function EventSourcedDbProvider({
  children,
  fallback,
  errorFallback,
}: EventSourcedDbProviderProps) {
  const [attempt, setAttempt] = useState(0);
  const { ready, error } = useEnsureDb({ ensureDb, deps: [attempt] });

  if (error) return errorFallback({ error, retry: () => setAttempt((n) => n + 1) });
  if (!ready) return fallback;
  return <EventSourcedDbContext value={dbProxy}>{children}</EventSourcedDbContext>;
}

/** The open database. Throws outside an {@link EventSourcedDbProvider}. */
export function useEventSourcedDb(): AppDb {
  const db = useContext(EventSourcedDbContext);
  if (!db) throw new Error("useEventSourcedDb must be used within an EventSourcedDbProvider");
  return db;
}
