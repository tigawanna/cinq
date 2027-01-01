import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface OwnSettingsState {
  /** The id under which this phone keeps its own settings. Null: it uses the ones for all phones. */
  phone: string | null;
  setPhone: (phone: string | null) => void;
}

let onHydrated: () => void;
/** Resolves once the saved id is in memory. */
export const ownSettingsReady = new Promise<void>((resolve) => {
  onHydrated = resolve;
});

/** Which settings this phone uses. Apart from the library, because it is about this phone only. */
export const useOwnSettings = create<OwnSettingsState>()(
  persist(
    (set) => ({
      phone: null,
      setPhone: (phone) => set({ phone }),
    }),
    {
      name: "cinq-own-settings",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ phone }) => ({ phone }),
      onRehydrateStorage: () => () => onHydrated(),
    },
  ),
);
