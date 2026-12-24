import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface AlertsState {
  /** Null: not answered yet, so the watchlist offers it. */
  isOn: boolean | null;
  setIsOn: (isOn: boolean) => void;
}

let onHydrated: () => void;
/** Resolves once the saved answer is in memory. */
export const alertsReady = new Promise<void>((resolve) => {
  onHydrated = resolve;
});

/** Whether the user wants release alerts on this phone. */
export const useAlerts = create<AlertsState>()(
  persist(
    (set) => ({
      isOn: null,
      setIsOn: (isOn) => set({ isOn }),
    }),
    {
      name: "cinq-alerts",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ isOn }) => ({ isOn }),
      onRehydrateStorage: () => () => onHydrated(),
    },
  ),
);
