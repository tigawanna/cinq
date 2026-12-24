import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { hasCinqServer } from "@/lib/env/client-env";

/**
 * Who answers catalogue requests.
 * - `device`: the phone calls TMDB itself, with the user's own key.
 * - `server`: the Cinq API does it, with its key.
 */
export type DataSource = "device" | "server";

interface DataSourceState {
  source: DataSource;
  /** The user's TMDB key. Lives in the device keystore, never in AsyncStorage. */
  tmdbKey: string | null;
  /** Whose release dates to show, e.g. "KE". Null: the country the phone is set to. */
  region: string | null;
  /** Goes up when the source or key changes, so failed screens know to retry. */
  revision: number;
  /** False until the saved source and key have been read from storage. */
  ready: boolean;
  setSource: (source: DataSource) => void;
  setRegion: (region: string | null) => void;
  /** Saves (or, with null, forgets) the key on this device. */
  setTmdbKey: (key: string | null) => Promise<void>;
}

const KEY_NAME = "tmdb-api-key";

let onHydrated: () => void;
const hydrated = new Promise<void>((resolve) => {
  onHydrated = resolve;
});

export const useDataSource = create<DataSourceState>()(
  persist(
    (set) => ({
      source: "device",
      tmdbKey: null,
      region: null,
      revision: 0,
      ready: false,
      setSource: (source) => set((s) => ({ source, revision: s.revision + 1 })),
      setRegion: (region) => set({ region }),
      setTmdbKey: async (tmdbKey) => {
        if (tmdbKey) await SecureStore.setItemAsync(KEY_NAME, tmdbKey);
        else await SecureStore.deleteItemAsync(KEY_NAME);
        set((s) => ({ tmdbKey, revision: s.revision + 1 }));
      },
    }),
    {
      name: "data-source",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ source, region }) => ({ source, region }),
      // Chosen in an earlier build that had a server: this one can only ask TMDB itself.
      merge: (saved, current) => {
        const merged = { ...current, ...(saved as Partial<DataSourceState> | undefined) };
        if (!hasCinqServer) merged.source = "device";
        return merged;
      },
      // Runs on failure too, so a broken store can't block requests forever.
      onRehydrateStorage: () => () => onHydrated(),
    },
  ),
);

/** The country in the phone's language setting, such as KE in "en-KE". */
export function phoneRegion(locale = Intl.DateTimeFormat().resolvedOptions().locale): string {
  return /[-_]([A-Z]{2})(?=$|[-_])/.exec(locale)?.[1] ?? "US";
}

export const currentRegion = () => useDataSource.getState().region ?? phoneRegion();

export const useRegion = () => useDataSource((s) => s.region) ?? phoneRegion();

async function loadKey() {
  try {
    const tmdbKey = await SecureStore.getItemAsync(KEY_NAME);
    if (tmdbKey) useDataSource.setState({ tmdbKey });
  } catch {
    // Unreadable (e.g. restored to another phone): the user enters it again.
  }
}

/**
 * Resolves once the saved source and key are in memory. Requests wait for it;
 * otherwise a cold start would briefly use the defaults.
 */
export const dataSourceReady = Promise.all([hydrated, loadKey()]).then(() =>
  useDataSource.setState({ ready: true }),
);

/**
 * Whether TMDB reads can work at all. Screens check this before mounting a
 * query: a phone without a key needs setting up, which is not a failed request.
 */
export function useCatalogueAccess(): "loading" | "needs_key" | "ready" {
  return useDataSource((s) => {
    if (!s.ready) return "loading";
    return s.source === "device" && !s.tmdbKey ? "needs_key" : "ready";
  });
}
