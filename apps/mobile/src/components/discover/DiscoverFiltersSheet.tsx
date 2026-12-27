import type { MediaType } from "@cinq/tmdb";
import { FilterSheet } from "@/components/shared/ui/FilterSheet";
import type { FilterSection } from "@/components/shared/ui/FilterSheet.types";
import { useToday } from "@/hooks/use-today";
import {
  isOutNow,
  LANGUAGE_OPTIONS,
  MIN_VOTE_OPTIONS,
  minVotesLabel,
  releaseOptions,
  sortOptions,
} from "@/store/discover-store";
import { useFeedFilters } from "./use-feed-filters";

/** Release, sort, genre, language and votes for one tab of Discover. */
export function DiscoverFiltersSheet({ type, onDismiss }: { type: MediaType; onDismiss: () => void }) {
  const today = useToday();
  const { feed, genres, selectedGenres, isDefault, ...set } = useFeedFilters(type);

  let genreState: FilterSection["state"];
  if (genres.isPending) genreState = "loading";
  else if (!genres.data) genreState = "error";

  const sections: FilterSection[] = [
    {
      title: type === "movie" ? "Release" : "First episode",
      options: releaseOptions(type, today).map(({ value, label }) => ({
        key: value,
        label,
        selected: feed.release === value,
        onPress: () => set.setRelease(value),
      })),
    },
    {
      title: "Sort by",
      options: sortOptions(type, feed.release).map(({ value, label }) => ({
        key: value,
        label,
        selected: feed.sort_by === value,
        onPress: () => set.setSort(value),
      })),
    },
    {
      title: "Genres",
      inTwoRows: true,
      state: genreState,
      options: (genres.data ?? []).map(({ id, name }) => ({
        key: id,
        label: name,
        selected: selectedGenres.includes(id),
        onPress: () => set.toggleGenre(id),
      })),
    },
    {
      title: "Original language",
      options: LANGUAGE_OPTIONS.map(({ value, label }) => ({
        key: value,
        label,
        selected: feed.with_original_language === value,
        onPress: () => set.setLanguage(value),
      })),
    },
  ];
  if (isOutNow(feed.release)) {
    sections.push({
      title: "Minimum votes",
      options: MIN_VOTE_OPTIONS.map((votes) => ({
        key: votes,
        label: minVotesLabel(votes),
        selected: feed.vote_count_gte === votes,
        onPress: () => set.setMinVotes(votes),
      })),
    });
  }
  return (
    <FilterSheet
      title={type === "movie" ? "Filter movies" : "Filter shows"}
      sections={sections}
      canReset={!isDefault}
      onReset={set.reset}
      onDismiss={onDismiss}
    />
  );
}
