import { app } from "@cinq/db/jazz";
import { mutationOptions } from "@tanstack/react-query";
import { useAll } from "jazz-tools/expo";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useTrakt } from "@/store/trakt-store";
import type { LibraryDb } from "../jazz";
import { useLibraryDb } from "../provider";
import { onDevice } from "../watchlist-queries";
import { mergeLibrary } from "../watchlist-rows";
import type { TraktCode } from "./api";
import { connect, disconnect } from "./connection";
import { pickTraktExport, readTraktAccount, type TraktPlan } from "./import";
import { syncWithTrakt } from "./sync";

// These also run without a connection, to say that there is none.
const always = { networkMode: "always" } as const;

export const connectTraktMutation = (onCode: (code: TraktCode | null) => void) =>
  mutationOptions({ ...always, mutationFn: (signal: AbortSignal) => connect(signal, onCode) });

export const disconnectTraktMutation = () => mutationOptions({ ...always, mutationFn: () => disconnect() });

export const readTraktAccountMutation = (db: LibraryDb, onRows: (count: number) => void) =>
  mutationOptions({ ...always, mutationFn: (signal: AbortSignal) => readTraktAccount(db, signal, onRows) });

export const pickTraktExportMutation = (db: LibraryDb) =>
  mutationOptions({ ...always, mutationFn: () => pickTraktExport(db) });

export function importTraktMutation(db: LibraryDb, onProgress: (done: number) => void) {
  return mutationOptions({
    ...onDevice,
    mutationFn: ({ data }: TraktPlan) => mergeLibrary({ db, incoming: data, onProgress }),
  });
}

/** After the last tap, so that a few episodes go together. */
const WAIT_MS = 10_000;
/** How often opening the app asks Trakt whether something changed there. */
const ASK_AGAIN_MS = 15 * 60_000;

/** Syncs with Trakt while the app is open, for who turned that on. Renders nothing. */
export function TraktSync() {
  return useTrakt((s) => s.isConnected && s.isInSync) ? <Syncing /> : null;
}

function Syncing() {
  const db = useLibraryDb();
  const newEpisodes = useAll(app.watched_episodes.where({ trakt: null })).data?.length ?? 0;
  const newMovies = useAll(app.watched_movies.where({ trakt: null })).data?.length ?? 0;
  const oldEpisodes = useAll(app.watched_episodes.where({ trakt: "removed" })).data?.length ?? 0;
  const oldMovies = useAll(app.watched_movies.where({ trakt: "removed" })).data?.length ?? 0;
  const waiting = [newEpisodes, newMovies, oldEpisodes, oldMovies].join();

  const syncRef = useRef<() => void>(undefined);

  useEffect(() => {
    const ending = new AbortController();
    syncRef.current = () => void syncWithTrakt(db, ending.signal);
    const ask = () => {
      if ((useTrakt.getState().syncedAt ?? 0) < Date.now() - ASK_AGAIN_MS) syncRef.current?.();
    };
    ask();
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") ask();
    });
    return () => {
      // Turned off, disconnected, or somebody else's lists: also stops a sync that is running.
      ending.abort();
      appState.remove();
    };
  }, [db]);

  // Below the effect above, which sets the ref and starts the first sync. That one takes everything along.
  useEffect(() => {
    if (waiting === "0,0,0,0" || useTrakt.getState().syncedAt === null) return;
    const timer = setTimeout(() => syncRef.current?.(), WAIT_MS);
    return () => clearTimeout(timer);
  }, [db, waiting]);
  return null;
}

/** For the button in Settings. The switch stops it. */
export const syncNow = (db: LibraryDb) => syncWithTrakt(db, new AbortController().signal);
