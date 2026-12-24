import type { MediaType } from "@cinq/tmdb";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface CalendarViewState {
  mediaType: MediaType;
  setMediaType: (mediaType: MediaType) => void;
}

/** Whether the calendar showed shows or movies last. */
export const useCalendarView = create<CalendarViewState>()(
  persist(
    (set) => ({
      mediaType: "tv",
      setMediaType: (mediaType) => set({ mediaType }),
    }),
    {
      name: "cinq-calendar-view",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ mediaType }) => ({ mediaType }),
    },
  ),
);
