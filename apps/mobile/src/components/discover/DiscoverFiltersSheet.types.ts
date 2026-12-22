import type { DiscoverFeed } from "@/data-access-layer/tmdb/collections";
import type { MediaType } from "@/data-access-layer/tmdb/types";

export interface DiscoverFiltersSheetProps {
  visible: boolean;
  type: MediaType;
  feed: DiscoverFeed;
  onApply: (feed: DiscoverFeed) => void;
  onDismiss: () => void;
}

export function minVotesLabel(votes: number) {
  return votes === 0 ? "Any" : `${votes.toLocaleString()}+`;
}
