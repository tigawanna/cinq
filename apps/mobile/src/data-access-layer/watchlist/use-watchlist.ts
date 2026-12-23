import { eq, useLiveQuery } from "@tanstack/react-db";
import { useCallback, useEffect, useState } from "react";
import { create } from "zustand";
import type { MediaType } from "@cinq/tmdb";
import type { MediaLike } from "@/types/unified-media";
import { db, DEFAULT_LIST_ID, ensureDb, toggleWatchlist, watchlistKey } from "./db";

interface OpenState {
  status: "loading" | "ready" | "error";
  error: Error | null;
}

/** `db` can only be read once the database is open; hooks wait for `ready`. */
const useOpenState = create<OpenState>(() => ({ status: "loading", error: null }));

async function openWatchlist() {
  useOpenState.setState({ status: "loading", error: null });
  try {
    await ensureDb();
    useOpenState.setState({ status: "ready" });
  } catch (error) {
    useOpenState.setState({ status: "error", error: error as Error });
  }
}

/** Mount once, near the root: opens the database. */
export function useOpenWatchlist() {
  useEffect(() => void openWatchlist(), []);
}

/** Saved titles, newest first. */
export function useWatchlist() {
  const { status, error } = useOpenState();
  const ready = status === "ready";
  const { data } = useLiveQuery({
    query: (q) =>
      ready
        ? q
            .from({ item: db.collections.watchlist_items })
            .where(({ item }) => eq(item.list_id, DEFAULT_LIST_ID))
            .orderBy(({ item }) => item.added_at, "desc")
        : undefined,
  });
  return { status, error, items: data ?? [], retry: openWatchlist };
}

/** Whether a title is saved; undefined until the database is open. */
export function useIsInWatchlist(type: MediaType, id: number): boolean | undefined {
  const ready = useOpenState((s) => s.status === "ready");
  const key = watchlistKey(type, id);
  const { data } = useLiveQuery({
    query: (q) =>
      ready
        ? q
            .from({ item: db.collections.watchlist_items })
            .where(({ item }) => eq(item.key, key))
            .select(({ item }) => ({ key: item.key }))
        : undefined,
  });
  return ready ? (data?.length ?? 0) > 0 : undefined;
}

export function useToggleWatchlist() {
  const [error, setError] = useState<Error | null>(null);
  const toggle = useCallback(async (media: MediaLike) => {
    setError(null);
    try {
      await toggleWatchlist(media);
    } catch (err) {
      setError(err as Error);
    }
  }, []);
  return { toggle, error };
}
