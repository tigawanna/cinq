import { startAutoSync, type AutoSync } from "event-sourced-sqlite";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { hasCinqServer } from "@/lib/env/client-env";
import { useAuthUser } from "../../auth/use-auth-user";
import { setBackgroundSync } from "./background-task";
import { acquireSharedLists, type SharedLists, type SyncSession } from "./database";
import { SYNC_SLOTS } from "./sync-slots";

export interface SharedListsState {
  /** Null while signed out, or while the file is opening. */
  lists: SharedLists | null;
  /** Why the file could not be opened, or why the last sync failed. */
  error: Error | null;
  /** For pull-to-refresh, and after sharing or joining. Does not wait for a slot. */
  syncNow: () => Promise<unknown>;
}

const signedOut: SharedListsState = { lists: null, error: null, syncNow: async () => null };
const SharedListsContext = createContext<SharedListsState>(signedOut);

/** Opens the lists of `session` and keeps them in sync until it changes. */
export function useSharedListsSession(session: SyncSession | null): SharedListsState {
  const [state, setState] = useState(signedOut);

  useEffect(() => {
    if (!session) return;
    let isCurrent = true;
    let stopSync: (() => Promise<void>) | null = null;
    const setError = (error: Error | null) => {
      if (isCurrent) setState((current) => (current.error === error ? current : { ...current, error }));
    };

    const opening = acquireSharedLists(session);
    opening.then(
      ({ lists }) => {
        if (!isCurrent) return;
        const autoSync: AutoSync = startAutoSync(lists.events, {
          slots: SYNC_SLOTS,
          onResult: (result) => setError(result.pushError ?? null),
          onError: setError,
        });
        const appState = AppState.addEventListener("change", (next) => {
          if (next !== "active") return;
          // The background task may have written rows, and timers stood still.
          void lists.events.announceWrites();
          autoSync.recheck();
        });
        stopSync = () => {
          appState.remove();
          return autoSync.stop();
        };
        setState({ lists, error: null, syncNow: autoSync.syncNow });
      },
      (error: unknown) => setError(error instanceof Error ? error : new Error(String(error))),
    );

    return () => {
      isCurrent = false;
      setState(signedOut);
      void opening
        .then(async ({ release }) => {
          await stopSync?.();
          await release();
        })
        .catch(() => undefined);
    };
  }, [session]);

  return state;
}

/** Shared lists of whoever is signed in. Never keeps the rest of the app waiting. */
export function SharedListsProvider({ children }: { children: ReactNode }) {
  const { user, initializing } = useAuthUser();
  const uid = hasCinqServer ? user?.uid : undefined;
  const session = useMemo(() => (uid ? { uid } : null), [uid]);
  const state = useSharedListsSession(session);

  useEffect(() => {
    if (initializing) return;
    setBackgroundSync(uid !== undefined).catch((error: unknown) => {
      console.warn("[sync] could not schedule background sync", error);
    });
  }, [uid, initializing]);

  return <SharedListsContext value={state}>{children}</SharedListsContext>;
}

export const useSharedLists = () => useContext(SharedListsContext);
