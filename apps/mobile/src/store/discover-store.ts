import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { DiscoverFeed, ReleaseWindow } from "@/data-access-layer/tmdb/collections";
import type { DiscoverSortBy, MediaType } from "@cinq/tmdb";

/** "Latest released" is the default feed for both tabs. */
export const DEFAULT_FEEDS: Record<MediaType, DiscoverFeed> = {
  movie: {
    sort_by: "primary_release_date.desc",
    with_genres: "",
    with_original_language: "",
    vote_count_gte: 0,
    release: "released",
  },
  tv: {
    sort_by: "first_air_date.desc",
    with_genres: "",
    with_original_language: "",
    vote_count_gte: 0,
    release: "released",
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

/** Titles that aren't out have no rating or earnings to sort by. */
export const UPCOMING_SORT_OPTIONS: Record<MediaType, { value: DiscoverSortBy; label: string }[]> = {
  movie: [
    { value: "popularity.desc", label: "Most awaited" },
    { value: "primary_release_date.asc", label: "Soonest" },
  ],
  tv: [
    { value: "popularity.desc", label: "Most awaited" },
    { value: "first_air_date.asc", label: "Soonest" },
  ],
};

export const sortOptions = (type: MediaType, release: ReleaseWindow) =>
  (release === "released" ? SORT_OPTIONS : UPCOMING_SORT_OPTIONS)[type];

export function releaseOptions(today: string): { value: ReleaseWindow; label: string }[] {
  const year = Number(today.slice(0, 4));
  return [
    { value: "released", label: "Out now" },
    { value: "next_30_days", label: "Next 30 days" },
    { value: "this_year", label: `Later in ${year}` },
    { value: "next_year", label: `In ${year + 1}` },
    { value: "all_upcoming", label: "All upcoming" },
  ];
}

/** The feed with another release window, and a sort and filters that make sense for it. */
export function withRelease(type: MediaType, feed: DiscoverFeed, release: ReleaseWindow): DiscoverFeed {
  const hasSort = sortOptions(type, release).some((option) => option.value === feed.sort_by);
  const wasReleased = feed.release === "released";
  const isReleased = release === "released";
  if (hasSort && wasReleased === isReleased) return { ...feed, release };
  const sort_by = isReleased ? DEFAULT_FEEDS[type].sort_by : "popularity.desc";
  return { ...feed, release, sort_by, vote_count_gte: 0 };
}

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

export function minVotesLabel(votes: number) {
  return votes === 0 ? "Any" : `${votes.toLocaleString()}+`;
}

/** Count of filters beyond the sort, for the filter button badge. */
export function activeFilterCount(feed: DiscoverFeed): number {
  return (
    (feed.with_genres ? feed.with_genres.split(",").length : 0) +
    (feed.with_original_language ? 1 : 0) +
    (feed.vote_count_gte > 0 ? 1 : 0) +
    (feed.release === "released" ? 0 : 1)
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
      // 2: feeds have `release`.
      version: 2,
      migrate: (saved) => ({ ...(saved as DiscoverState), feeds: DEFAULT_FEEDS }),
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ mediaType: state.mediaType, feeds: state.feeds }),
    },
  ),
);
