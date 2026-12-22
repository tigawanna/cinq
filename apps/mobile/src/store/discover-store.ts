import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { DiscoverFeed } from "@/data-access-layer/tmdb/collections";
import type { DiscoverSortBy, MediaType } from "@/data-access-layer/tmdb/types";

/** "Latest released" is the default feed for both tabs. */
export const DEFAULT_FEEDS: Record<MediaType, DiscoverFeed> = {
  movie: {
    sort_by: "primary_release_date.desc",
    with_genres: "",
    with_original_language: "",
    vote_count_gte: 0,
  },
  tv: {
    sort_by: "first_air_date.desc",
    with_genres: "",
    with_original_language: "",
    vote_count_gte: 0,
  },
};

export const SORT_OPTIONS: Record<MediaType, { value: DiscoverSortBy; label: string }[]> = {
  movie: [
    { value: "primary_release_date.desc", label: "Latest" },
    { value: "popularity.desc", label: "Popular" },
    { value: "vote_average.desc", label: "Top rated" },
    { value: "revenue.desc", label: "Box office" },
  ],
  tv: [
    { value: "first_air_date.desc", label: "Latest" },
    { value: "popularity.desc", label: "Popular" },
    { value: "vote_average.desc", label: "Top rated" },
  ],
};

export const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "hi", label: "Hindi" },
  { value: "sw", label: "Swahili" },
] as const;

export const MIN_VOTE_OPTIONS = [0, 10, 100, 1000] as const;

/** Count of filters beyond the sort, for the filter button badge. */
export function activeFilterCount(feed: DiscoverFeed): number {
  return (
    (feed.with_genres ? feed.with_genres.split(",").length : 0) +
    (feed.with_original_language ? 1 : 0) +
    (feed.vote_count_gte > 0 ? 1 : 0)
  );
}

/** Canonical genre list: unique, ascending, comma-joined (stable feed identity). */
export function genresToParam(ids: number[]): string {
  return [...new Set(ids)].sort((a, b) => a - b).join(",");
}

export function genresFromParam(value: string): number[] {
  return value
    .split(",")
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0);
}

interface DiscoverState {
  mediaType: MediaType;
  feeds: Record<MediaType, DiscoverFeed>;
  /** Raw search box text (not persisted). */
  query: string;
  setMediaType: (type: MediaType) => void;
  setFeed: (type: MediaType, patch: Partial<DiscoverFeed>) => void;
  resetFeed: (type: MediaType) => void;
  setQuery: (query: string) => void;
}

/** UI state for Discover: which tab is open and each tab's feed filters. */
export const useDiscoverStore = create<DiscoverState>()(
  persist(
    (set) => ({
      mediaType: "movie",
      feeds: DEFAULT_FEEDS,
      query: "",
      setMediaType: (mediaType) => set({ mediaType }),
      setFeed: (type, patch) =>
        set((state) => ({ feeds: { ...state.feeds, [type]: { ...state.feeds[type], ...patch } } })),
      resetFeed: (type) =>
        set((state) => ({ feeds: { ...state.feeds, [type]: DEFAULT_FEEDS[type] } })),
      setQuery: (query) => set({ query }),
    }),
    {
      name: "cinq-discover",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ mediaType: state.mediaType, feeds: state.feeds }),
    },
  ),
);
