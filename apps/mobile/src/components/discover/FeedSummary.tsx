import type { MediaType } from "@cinq/tmdb";
import { useQuery } from "@tanstack/react-query";
import { ViewSummary } from "@/components/shared/ui/ViewSummary";
import type { DiscoverFeed } from "@/data-access-layer/tmdb/collections";
import { genresQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { genresFromParam, LANGUAGE_OPTIONS, SORT_OPTIONS } from "@/store/discover-store";
import { minVotesLabel } from "./DiscoverFiltersSheet.types";

/** The feed's sort and active filters in words. They are changed in the filters sheet. */
export function FeedSummary({ type, feed }: { type: MediaType; feed: DiscoverFeed }) {
  const genreIds = genresFromParam(feed.with_genres);
  const { data: genres } = useQuery({ ...genresQueryOptions(type), enabled: genreIds.length > 0 });

  return (
    <ViewSummary
      parts={[
        SORT_OPTIONS[type].find((option) => option.value === feed.sort_by)?.label,
        ...genreIds.map((id) => genres?.find((genre) => genre.id === id)?.name),
        LANGUAGE_OPTIONS.find((option) => option.value === feed.with_original_language)?.label,
        feed.vote_count_gte > 0 ? `${minVotesLabel(feed.vote_count_gte)} votes` : undefined,
      ]}
    />
  );
}
