import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_ACTOR_VIEW, type ActorView } from "@/components/discover/actor-titles";
import type { DiscoverFeed, ReleaseWindow } from "@/data-access-layer/tmdb/collections";
import type { DiscoverSortBy, MediaType, Person } from "@cinq/tmdb";
import { t } from "@/locales/text";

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
    { value: "primary_release_date.desc", label: t("discover.latest") },
    { value: "popularity.desc", label: t("discover.popular") },
    { value: "vote_average.desc", label: t("discover.topRated") },
    { value: "revenue.desc", label: t("discover.boxOffice") },
  ],
  tv: [
    { value: "first_air_date.desc", label: t("discover.latest") },
    { value: "popularity.desc", label: t("discover.popular") },
    { value: "vote_average.desc", label: t("discover.topRated") },
  ],
};

/** Titles that aren't out have no rating or earnings to sort by. */
export const UPCOMING_SORT_OPTIONS: Record<MediaType, { value: DiscoverSortBy; label: string }[]> = {
  movie: [
    { value: "popularity.desc", label: t("discover.mostAwaited") },
    { value: "primary_release_date.asc", label: t("discover.soonest") },
  ],
  tv: [
    { value: "popularity.desc", label: t("discover.mostAwaited") },
    { value: "first_air_date.asc", label: t("discover.soonest") },
  ],
};

/** Whether these titles are out already. The other windows are ahead. */
export const isOutNow = (release: ReleaseWindow) => release === "released" || release === "theatres" || release === "digital";

export const sortOptions = (type: MediaType, release: ReleaseWindow) =>
  (isOutNow(release) ? SORT_OPTIONS : UPCOMING_SORT_OPTIONS)[type];

export function releaseOptions(type: MediaType, today: string): { value: ReleaseWindow; label: string }[] {
  const year = Number(today.slice(0, 4));
  return [
    { value: "released", label: t("discover.outNow") },
    // TMDB has these dates for movies only.
    ...(type === "movie"
      ? [
          { value: "theatres" as const, label: t("release.inTheatresHeading") },
          { value: "digital" as const, label: t("release.onDigitalHeading") },
        ]
      : []),
    { value: "next_30_days", label: t("discover.next30Days") },
    { value: "this_year", label: t("discover.laterInYear", { year: String(year) }) },
    { value: "next_year", label: t("discover.inYear", { year: String(year + 1) }) },
    { value: "all_upcoming", label: t("discover.allUpcoming") },
  ];
}

/** The feed with another release window, and a sort and filters that make sense for it. */
export function withRelease(type: MediaType, feed: DiscoverFeed, release: ReleaseWindow): DiscoverFeed {
  const hasSort = sortOptions(type, release).some((option) => option.value === feed.sort_by);
  const isReleased = isOutNow(release);
  if (hasSort && isOutNow(feed.release) === isReleased) return { ...feed, release };
  const sort_by = isReleased ? DEFAULT_FEEDS[type].sort_by : "popularity.desc";
  return { ...feed, release, sort_by, vote_count_gte: 0 };
}

export const LANGUAGE_OPTIONS = [
  { value: "en", label: t("discover.english") },
  { value: "ja", label: t("discover.japanese") },
  { value: "ko", label: t("discover.korean") },
  { value: "es", label: t("discover.spanish") },
  { value: "fr", label: t("discover.french") },
  { value: "hi", label: t("discover.hindi") },
  { value: "sw", label: t("discover.swahili") },
] as const;

export const MIN_VOTE_OPTIONS = [0, 10, 100, 1000] as const;

export function minVotesLabel(votes: number) {
  return votes === 0 ? t("discover.any") : `${votes.toLocaleString()}+`;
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

/** Actors show movies and shows together, so they have a tab of their own. */
export type DiscoverTab = MediaType | "person";

const TAB_ORDER: readonly DiscoverTab[] = ["movie", "tv", "person"];

interface DiscoverState {
  tab: DiscoverTab;
  /** The last move was to a tab further right. */
  movedRight: boolean;
  feeds: Record<MediaType, DiscoverFeed>;
  /** Raw search box text (not persisted). */
  query: string;
  /** Goes up when the search box must be emptied: the native one keeps its own text. */
  queryClears: number;
  /** Whose movies and shows the Actors tab lists (not persisted). */
  actor: Person | null;
  actorView: ActorView;
  setTab: (tab: DiscoverTab) => void;
  setFeed: (type: MediaType, patch: Partial<DiscoverFeed>) => void;
  resetFeed: (type: MediaType) => void;
  setQuery: (query: string) => void;
  clearQuery: () => void;
  /** Also empties the search box: their titles take the place of the names. */
  setActor: (actor: Person | null) => void;
  setActorView: (change: Partial<ActorView>) => void;
}

export function migrateDiscover(saved: unknown, version: number): Pick<DiscoverState, "tab" | "feeds"> {
  const old = (saved ?? {}) as { mediaType?: MediaType; tab?: DiscoverTab; feeds?: DiscoverState["feeds"] };
  return {
    tab: old.tab ?? old.mediaType ?? "movie",
    feeds: version < 2 || !old.feeds ? DEFAULT_FEEDS : old.feeds,
  };
}

/** UI state for Discover: which tab is open and each tab's feed filters. */
export const useDiscoverStore = create<DiscoverState>()(
  persist(
    (set) => ({
      tab: "movie",
      movedRight: false,
      feeds: DEFAULT_FEEDS,
      query: "",
      queryClears: 0,
      actor: null,
      actorView: DEFAULT_ACTOR_VIEW,
      setTab: (tab) =>
        set((state) => ({ tab, movedRight: TAB_ORDER.indexOf(tab) > TAB_ORDER.indexOf(state.tab) })),
      setFeed: (type, patch) =>
        set((state) => ({ feeds: { ...state.feeds, [type]: { ...state.feeds[type], ...patch } } })),
      resetFeed: (type) =>
        set((state) => ({ feeds: { ...state.feeds, [type]: DEFAULT_FEEDS[type] } })),
      setQuery: (query) => set({ query }),
      clearQuery: () => set((state) => ({ query: "", queryClears: state.queryClears + 1 })),
      setActor: (actor) =>
        set((state) => ({
          actor,
          actorView: DEFAULT_ACTOR_VIEW,
          query: "",
          queryClears: state.queryClears + 1,
        })),
      setActorView: (change) => set((state) => ({ actorView: { ...state.actorView, ...change } })),
    }),
    {
      name: "cinq-discover",
      // 2: feeds have `release`. 3: `mediaType` became `tab`.
      version: 3,
      migrate: migrateDiscover,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ tab: state.tab, feeds: state.feeds }),
    },
  ),
);
