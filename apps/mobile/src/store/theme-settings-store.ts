import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AccentId } from "@/hooks/theme/brand";

export type AppearanceMode = "system" | "light" | "dark";

interface ThemeSettingsState {
  /** Light / dark, or follow the system. */
  appearance: AppearanceMode;
  /**
   * Use the wallpaper (Material You) palette where the device has one. When
   * on, it wins over `accent`; turning it off falls back to `accent`.
   */
  dynamicColor: boolean;
  /** Seed colour used when wallpaper colours are off or unavailable. `cinq` is the brand theme. */
  accent: AccentId;
  setAppearance: (appearance: AppearanceMode) => void;
  setDynamicColor: (enabled: boolean) => void;
  /** Picking an accent also turns wallpaper colours off, so the choice is visible straight away. */
  pickAccent: (accent: AccentId) => void;
}

export const useThemeSettings = create<ThemeSettingsState>()(
  persist(
    (set) => ({
      appearance: "system",
      dynamicColor: true,
      accent: "cinq",
      setAppearance: (appearance) => set({ appearance }),
      setDynamicColor: (dynamicColor) => set({ dynamicColor }),
      pickAccent: (accent) => set({ accent, dynamicColor: false }),
    }),
    {
      name: "theme-settings",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ appearance, dynamicColor, accent }) => ({ appearance, dynamicColor, accent }),
    },
  ),
);
