import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { DiscoverFeed } from "@/data-access-layer/tmdb/collections";
import { genresQueryOptions } from "@/data-access-layer/tmdb/query-options";
import type { MediaType } from "@/data-access-layer/tmdb/types";
import { DEFAULT_FEEDS, genresFromParam, genresToParam } from "@/store/discover-store";

/**
 * Local draft of the filter sheet. Changes only reach the feed (and so the
 * API) on Apply, so toggling five genres doesn't fire five requests.
 * The sheet content mounts only while open, so each opening starts from the
 * current feed.
 */
export function useFilterDraft(type: MediaType, feed: DiscoverFeed) {
  const [draft, setDraft] = useState(feed);
  const genres = useQuery(genresQueryOptions(type));

  const selectedGenres = genresFromParam(draft.with_genres);

  return {
    draft,
    genres,
    selectedGenres,
    setSort: (sort_by: DiscoverFeed["sort_by"]) => setDraft((d) => ({ ...d, sort_by })),
    toggleGenre: (id: number) =>
      setDraft((d) => {
        const current = genresFromParam(d.with_genres);
        const next = current.includes(id) ? current.filter((g) => g !== id) : [...current, id];
        return { ...d, with_genres: genresToParam(next) };
      }),
    setLanguage: (lang: string) =>
      setDraft((d) => ({ ...d, with_original_language: d.with_original_language === lang ? "" : lang })),
    setMinVotes: (votes: number) => setDraft((d) => ({ ...d, vote_count_gte: votes })),
    reset: () => setDraft(DEFAULT_FEEDS[type]),
  };
}
