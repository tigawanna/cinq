import { app } from "@cinq/db/jazz";
import { mutationOptions } from "@tanstack/react-query";
import { useAll } from "jazz-tools/expo";
import { useEffect, useMemo, useRef } from "react";
import { AppState } from "react-native";
import { useTrakt } from "@/store/trakt-store";
import type { LibraryDb } from "../jazz";
import type { SeasonRow } from "../progress/season-rows";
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

/** Watched episodes that Trakt doesn't have, and those that it still has to remove. */
function countWaiting(seasons: readonly SeasonRow[]): [number, number] {
  let [added, removed] = [0, 0];
  for (const { episodes, trakt_sent, trakt_seen, trakt_removed } of seasons) {
    added += episodes.length - trakt_sent.length - trakt_seen.length;
    removed += trakt_removed.length;
  }
  return [added, removed];
}

function Syncing() {
  const db = useLibraryDb();
  const seasons = useAll(app.watched_seasons).data;
  const [newEpisodes, oldEpisodes] = useMemo(() => countWaiting(seasons ?? []), [seasons]);
  const newMovies = useAll(app.watched_movies.where({ trakt: null })).data?.length ?? 0;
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
