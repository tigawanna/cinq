import { useCallback, useEffect, useState } from "react";
import { create } from "zustand";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import type { MediaType } from "@/data-access-layer/tmdb/types";
import type { MediaLike } from "@/types/unified-media";
import {
  addToCollection,
  collectionKey,
  removeFromCollection,
  subscribeToCollection,
  type CollectionItem,
} from "./collection-api";

type CollectionStatus = "signed-out" | "loading" | "ready" | "error";

interface CollectionState {
  status: CollectionStatus;
  items: CollectionItem[];
  keys: Set<string>;
  error: Error | null;
}

/**
 * One Firestore listener for the whole app (started by `useCollectionSync` in
 * the container layout); screens read from this store so the Collection tab,
 * detail screen and cards never open their own listeners.
 */
const useCollectionStore = create<CollectionState>(() => ({
  status: "signed-out",
  items: [],
  keys: new Set(),
  error: null,
}));

const setItems = (items: CollectionItem[]) =>
  useCollectionStore.setState({
    status: "ready",
    items,
    keys: new Set(items.map((item) => item.key)),
    error: null,
  });

/** Mount once: follows the signed-in user and keeps the store in sync. */
export function useCollectionSync() {
  const { user } = useAuthUser();
  const uid = user?.uid ?? null;
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!uid) {
      useCollectionStore.setState({ status: "signed-out", items: [], keys: new Set(), error: null });
      return;
    }
    useCollectionStore.setState({ status: "loading", error: null });
    try {
      return subscribeToCollection(uid, setItems, (error) =>
        useCollectionStore.setState({ status: "error", error }),
      );
    } catch (error) {
      useCollectionStore.setState({ status: "error", error: error as Error });
      return undefined;
    }
  }, [uid, attempt]);

  // Exposed through the store so the Collection screen's Retry can restart the listener.
  useEffect(() => {
    retryListener = () => setAttempt((n) => n + 1);
    return () => {
      retryListener = null;
    };
  }, []);
}

let retryListener: (() => void) | null = null;

export function useCollection() {
  const status = useCollectionStore((s) => s.status);
  const items = useCollectionStore((s) => s.items);
  const error = useCollectionStore((s) => s.error);
  return { status, items, error, retry: () => retryListener?.() };
}

export function useIsInCollection(type: MediaType, id: number) {
  return useCollectionStore((s) => s.keys.has(collectionKey(type, id)));
}

/** Add or remove a title. `toggle` resolves to false when the user must sign in first. */
export function useToggleCollection() {
  const { user, available } = useAuthUser();
  const uid = user?.uid ?? null;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const toggle = useCallback(
    async (item: MediaLike): Promise<boolean> => {
      if (!uid) return false;
      const saved = useCollectionStore.getState().keys.has(collectionKey(item.media_type, item.id));
      setPending(true);
      setError(null);
      try {
        if (saved) await removeFromCollection(uid, item.media_type, item.id);
        else await addToCollection(uid, item);
      } catch (err) {
        setError(err as Error);
      } finally {
        setPending(false);
      }
      return true;
    },
    [uid],
  );

  return { toggle, pending, error, signedIn: uid !== null, available };
}
