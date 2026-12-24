import { mutationOptions } from "@tanstack/react-query";
import type { MediaLike } from "@/types/unified-media";
import { exportWatchlists, importWatchlists } from "../event-sourced/backup/file";
import type { WatchlistItem } from "../event-sourced/rows/watchlist-rows";
import type { SqliteDb } from "./database";
import { useListsDb } from "./provider";
import { useSqliteWatchlistItems, useSqliteWatchlists } from "./queries";
import {
  createWatchlist,
  deleteWatchlist,
  mergeLibrary,
  readLibrary,
  renameWatchlist,
  restoreToList,
  toggleInList,
} from "./watchlist-rows";

/** Every list with its count and newest posters, the one added to most recently first. */
export const useWatchlists = () => useSqliteWatchlists(useListsDb());

/** The titles in one list, newest first. */
export const useWatchlistItems = (listId: string) => useSqliteWatchlistItems({ db: useListsDb(), listId });

// These only touch the device, so they must also run offline: by default React
// Query pauses mutations until there is a connection.
const onDevice = { networkMode: "always" } as const;

export function toggleInListMutation(db: SqliteDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { media: MediaLike; listId: string }) => toggleInList({ db, ...input }),
  });
}

export function restoreToListMutation(db: SqliteDb) {
  return mutationOptions({ ...onDevice, mutationFn: (item: WatchlistItem) => restoreToList({ db, item }) });
}

export function createWatchlistMutation(db: SqliteDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { name: string; media?: MediaLike }) => createWatchlist({ db, ...input }),
  });
}

export function renameWatchlistMutation(db: SqliteDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: (input: { id: string; name: string }) => renameWatchlist({ db, ...input }),
  });
}

export function deleteWatchlistMutation(db: SqliteDb) {
  return mutationOptions({ ...onDevice, mutationFn: (id: string) => deleteWatchlist({ db, id }) });
}

export function exportWatchlistsMutation(db: SqliteDb) {
  return mutationOptions({ ...onDevice, mutationFn: () => exportWatchlists(readLibrary(db)) });
}

export function importWatchlistsMutation(db: SqliteDb) {
  return mutationOptions({
    ...onDevice,
    mutationFn: () => importWatchlists((incoming) => mergeLibrary({ db, incoming })),
  });
}
