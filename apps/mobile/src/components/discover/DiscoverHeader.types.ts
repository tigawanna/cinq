import type { MediaType } from "@cinq/tmdb";
import type { DiscoverFeed } from "@/data-access-layer/tmdb/collections";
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
  /** True while search results replace the feed (the feed summary is hidden). */
  searching: boolean;
  feed: DiscoverFeed;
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
