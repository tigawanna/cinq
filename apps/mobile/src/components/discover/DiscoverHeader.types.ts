import type { ReactNode } from "react";
import type { ExpandingOption } from "@/components/shared/ui/ExpandingSwitch";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";
import type { DiscoverTab } from "@/store/discover-store";

export interface AccountMenuState {
  /** False in builds without Firebase: the menu explains sign-in is unavailable. */
  available: boolean;
  user: { displayName: string | null; email: string | null } | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

export interface DiscoverHeaderProps {
  tab: DiscoverTab;
  onTabChange: (tab: DiscoverTab) => void;
  query: string;
  onQueryChange: (query: string) => void;
  onQueryClear: () => void;
  /** See `queryClears` in the store. */
  queryClears: number;
  /** False while search results or nothing at all is shown: there is nothing to filter. */
  canFilter: boolean;
  filterCount: number;
  /** What the list below shows, in words. */
  summary: ReactNode;
  onOpenFilters: () => void;
  orientation: ListOrientation;
  onToggleOrientation: () => void;
  account: AccountMenuState;
}

export const DISCOVER_TABS: readonly ExpandingOption<DiscoverTab>[] = [
  { value: "movie", label: "Movies", icon: "movie" },
  { value: "tv", label: "Shows", icon: "tv" },
  { value: "person", label: "Actors", icon: "person" },
];

export const SEARCH_PLACEHOLDER: Record<DiscoverTab, string> = {
  movie: "Search movies",
  tv: "Search shows",
  person: "Search actors",
};
