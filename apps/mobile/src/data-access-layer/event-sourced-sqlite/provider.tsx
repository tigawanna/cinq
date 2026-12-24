import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { listsDb, type SqliteDb } from "./database";
import { SqliteSavedTitlesProvider } from "./queries";

const ListsDbContext = createContext<SqliteDb | null>(null);

interface ListsDbProviderProps {
  children: ReactNode;
  /** Shown while SQLite is opening. */
  fallback: ReactNode;
  /** Shown when the database can't be opened. */
  errorFallback: (props: { error: Error; retry: () => void }) => ReactNode;
}

type State = { db: SqliteDb } | { error: Error } | null;

/** Opens this phone's lists once and renders `children` only when they are ready. */
export function ListsDbProvider({ children, fallback, errorFallback }: ListsDbProviderProps) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    let isCurrent = true;
    listsDb.ensureDb().then(
      (db) => isCurrent && setState({ db }),
      (error: unknown) =>
        isCurrent && setState({ error: error instanceof Error ? error : new Error(String(error)) }),
    );
    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  if (!state) return fallback;
  if ("error" in state) {
    const retry = () => {
      setState(null);
      setAttempt((count) => count + 1);
    };
    return errorFallback({ error: state.error, retry });
  }
  return (
    <ListsDbContext value={state.db}>
      <SqliteSavedTitlesProvider db={state.db}>{children}</SqliteSavedTitlesProvider>
    </ListsDbContext>
  );
}

/** The open lists. Throws outside a {@link ListsDbProvider}. */
export function useListsDb(): SqliteDb {
  const db = useContext(ListsDbContext);
  if (!db) throw new Error("useListsDb must be used within a ListsDbProvider");
  return db;
}
