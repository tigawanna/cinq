import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect } from "react";
import { Dimensions } from "react-native";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SeenInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface WindowInsetsState {
  /** By the size of the window, such as "800x360". Only of the whole screen, so there are few. */
  seen: Record<string, SeenInsets>;
  see: (size: string, insets: SeenInsets) => void;
}

const sizeOf = (width: number, height: number) => `${Math.round(width)}x${Math.round(height)}`;

/** What the camera and the bars of the system take, upright and on its side. Saved, so that the first turn knows it. */
const useWindowInsets = create<WindowInsetsState>()(
  persist(
    (set) => ({
      seen: {},
      see: (size, insets) => set(({ seen }) => ({ seen: { ...seen, [size]: insets } })),
    }),
    {
      name: "cinq-window-insets",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ seen }) => ({ seen }),
    },
  ),
);

/** What they take once the phone is turned, or null while it was never turned. */
export function useTurnedInsets(): SeenInsets | null {
  const { width, height } = useSafeAreaFrame();
  return useWindowInsets((s) => s.seen[sizeOf(height, width)] ?? null);
}

/** Remembers them for the way the phone is held now. */
export function useRememberInsets() {
  const { width, height } = useSafeAreaFrame();
  const { top, bottom, left, right } = useSafeAreaInsets();
  useEffect(() => {
    const size = sizeOf(width, height);
    const screen = Dimensions.get("screen");
    // A split screen or a window on a Chromebook can have any size.
    if (size !== sizeOf(screen.width, screen.height)) return;
    const { seen, see } = useWindowInsets.getState();
    const last = seen[size];
    if (last?.top === top && last.bottom === bottom && last.left === left && last.right === right) return;
    see(size, { top, bottom, left, right });
  }, [width, height, top, bottom, left, right]);
}
