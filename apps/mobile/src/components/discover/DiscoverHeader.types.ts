import type { DiscoverSortBy, MediaType } from "@/data-access-layer/tmdb/types";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";

export interface AccountMenuState {
  /** False in builds without Firebase: the menu explains sign-in is unavailable. */
  available: boolean;
  user: { displayName: string | null; email: string | null } | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

export interface DiscoverHeaderProps {
  mediaType: MediaType;
  onMediaTypeChange: (type: MediaType) => void;
  query: string;
  onQueryChange: (query: string) => void;
  /** True while search results replace the feed (sort chips are hidden). */
  searching: boolean;
  sortOptions: { value: DiscoverSortBy; label: string }[];
  sortBy: DiscoverSortBy;
  onSortChange: (sortBy: DiscoverSortBy) => void;
  filterCount: number;
  onOpenFilters: () => void;
  orientation: ListOrientation;
  onToggleOrientation: () => void;
  account: AccountMenuState;
}

export const MEDIA_TABS = [
  { value: "movie", label: "Movies", icon: "movie" },
  { value: "tv", label: "Shows", icon: "tv" },
] as const satisfies readonly { value: MediaType; label: string; icon: "movie" | "tv" }[];
