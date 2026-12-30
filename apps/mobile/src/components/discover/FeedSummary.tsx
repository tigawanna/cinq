import type { MediaType } from "@cinq/tmdb";
import { useQuery } from "@tanstack/react-query";
import { ViewSummary } from "@/components/shared/ui/ViewSummary";
import type { DiscoverFeed } from "@/data-access-layer/tmdb/collections";
import { genresQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { useToday } from "@/hooks/use-today";
import { t } from "@/locales/text";
import { genresFromParam, LANGUAGE_OPTIONS, minVotesLabel, releaseOptions, sortOptions } from "@/store/discover-store";

/** The feed's sort and active filters in words. They are changed in the filters sheet. */
export function FeedSummary({ type, feed }: { type: MediaType; feed: DiscoverFeed }) {
  const today = useToday();
  const genreIds = genresFromParam(feed.with_genres);
  const { data: genres } = useQuery({ ...genresQueryOptions(type), enabled: genreIds.length > 0 });

  return (
    <ViewSummary
      parts={[
        feed.release === "released"
          ? undefined
          : releaseOptions(type, today).find((option) => option.value === feed.release)?.label,
        sortOptions(type, feed.release).find((option) => option.value === feed.sort_by)?.label,
        ...genreIds.map((id) => genres?.find((genre) => genre.id === id)?.name),
        LANGUAGE_OPTIONS.find((option) => option.value === feed.with_original_language)?.label,
        feed.vote_count_gte > 0 ? t("discover.minVotes", { number: minVotesLabel(feed.vote_count_gte) }) : undefined,
      ]}
    />
  );
}
