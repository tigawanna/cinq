import { mutationOptions } from "@tanstack/react-query";
import { useMemo } from "react";
import type { MediaLike } from "@/types/unified-media";
import { exportWatchlists, importWatchlists } from "./backup/file";
import type { LibraryDb } from "./database/database";
import { readLibrary, toLibraryData } from "./library";
import { summarizeLists, type WatchlistItem } from "./lists";
import { useLibrary } from "./provider";
import {
  createWatchlist,
  deleteWatchlist,
  mergeLibrary,
  renameWatchlist,
  restoreToList,
  shareWatchlist,
  toggleInList,
} from "./watchlist-rows";

/** Every list with its count and newest posters, the one added to most recently first. */
export function useWatchlists() {
  const { lists, items } = useLibrary();
  return useMemo(() => summarizeLists(lists, items), [lists, items]);
}

/** The titles in one list, newest first. */
export function useWatchlistItems(listId: string) {
  const { items } = useLibrary();
  return useMemo(() => items.filter((item) => item.list_id === listId), [items, listId]);
}

/**
 * For writes to the library. They only touch the device, so they must also run offline: by default React
 * Query pauses mutations until there is a connection. The scope runs them one after the other, so
 * that the second tap of a double tap sees what the first one did.
 */
export const onDevice = { networkMode: "always", scope: { id: "library" } } as const;

export function toggleInListMutation(db: LibraryDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { media: MediaLike; listId: string }) => toggleInList({ db, ...input }),
  });
}

export function restoreToListMutation(db: LibraryDb) {
  return mutationOptions({ ...onDevice, mutationFn: (item: WatchlistItem) => restoreToList({ db, item }) });
}

export function createWatchlistMutation(db: LibraryDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { name: string; media?: MediaLike }) => createWatchlist({ db, ...input }),
  });
}

export function renameWatchlistMutation(db: LibraryDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { id: string; name: string }) => renameWatchlist({ db, ...input }),
  });
}

export function shareWatchlistMutation(db: LibraryDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: Omit<Parameters<typeof shareWatchlist>[0], "db">) => shareWatchlist({ db, ...input }),
  });
}

export function deleteWatchlistMutation(db: LibraryDb) {
  return mutationOptions({ ...onDevice, mutationFn: (id: string) => deleteWatchlist({ db, id }) });
}

// Not in the scope: they wait for the user to pick a file or an app.
export function exportWatchlistsMutation(db: LibraryDb) {
  return mutationOptions({
    networkMode: "always",
    mutationFn: async () => exportWatchlists(toLibraryData(await readLibrary(db))),
  });
}

export function importWatchlistsMutation(db: LibraryDb) {
  return mutationOptions({
    networkMode: "always",
    mutationFn: () => importWatchlists((incoming) => mergeLibrary({ db, incoming })),
  });
}
