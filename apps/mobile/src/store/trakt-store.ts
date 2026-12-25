import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * This phone's connection to Trakt. The tokens are in the device keystore, see
 * `library/trakt/connection.ts`. Not in Jazz: another phone needs its own connection.
 */
interface TraktState {
  isConnected: boolean;
  username: string | null;
  /** Whether watching something in Cinq also counts on Trakt, and the other way round. */
  isInSync: boolean;
  /**
   * The Jazz account that was combined with this Trakt account. For any other one, and after sync was
   * off, the next sync adds what is missing on both sides and removes nothing.
   */
  combinedWith: string | null;
  /** Trakt's time of the last change that Cinq knows about. */
  activity: string | null;
  /** When Cinq last read the whole history. */
  readAt: number;
  syncedAt: number | null;
  /** Not saved: how the sync is going now. */
  isSyncing: boolean;
  /** Not saved: safe to show. */
  error: string | null;
}

const FRESH = { combinedWith: null, activity: null, readAt: 0, syncedAt: null, error: null };

export const useTrakt = create<TraktState>()(
  persist(
    (): TraktState => ({ isConnected: false, username: null, isInSync: false, isSyncing: false, ...FRESH }),
    {
      name: "cinq-trakt",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ isSyncing: _, error: __, ...saved }) => saved,
    },
  ),
);

export const setTraktInSync = (isInSync: boolean) => useTrakt.setState({ ...FRESH, isInSync });
export const setTraktConnected = (username: string | null) =>
  useTrakt.setState({ ...FRESH, isConnected: true, username, isInSync: false });
export const setTraktDisconnected = (error: string | null = null) =>
  useTrakt.setState({ ...FRESH, isConnected: false, username: null, isInSync: false, error });
