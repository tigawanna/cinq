import type { MediaType } from "@cinq/tmdb";
import { useQuery } from "@tanstack/react-query";
import type { DiscoverFeed } from "@/data-access-layer/tmdb/collections";
import { genresQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { DEFAULT_FEEDS, genresFromParam, genresToParam, useDiscoverStore, withRelease } from "@/store/discover-store";

/** The filters of one tab. A change shows in the feed at once: there is nothing to confirm. */
export function useFeedFilters(type: MediaType) {
  const feed = useDiscoverStore((state) => state.feeds[type]);
  const genres = useQuery(genresQueryOptions(type));

  const change = (next: (feed: DiscoverFeed) => Partial<DiscoverFeed>) => {
    // From the store, because a second tap can come before this renders again.
    const { feeds, setFeed } = useDiscoverStore.getState();
    setFeed(type, next(feeds[type]));
  };

  return {
    feed,
    genres,
    selectedGenres: genresFromParam(feed.with_genres),
    isDefault: (Object.keys(feed) as (keyof DiscoverFeed)[]).every((key) => feed[key] === DEFAULT_FEEDS[type][key]),
    setRelease: (release: DiscoverFeed["release"]) => change((now) => withRelease(type, now, release)),
    setSort: (sort_by: DiscoverFeed["sort_by"]) => change(() => ({ sort_by })),
    toggleGenre: (id: number) =>
      change(({ with_genres }) => {
        const current = genresFromParam(with_genres);
        const next = current.includes(id) ? current.filter((genre) => genre !== id) : [...current, id];
        return { with_genres: genresToParam(next) };
      }),
    setLanguage: (language: string) =>
      change((now) => ({ with_original_language: now.with_original_language === language ? "" : language })),
    setMinVotes: (votes: number) => change(() => ({ vote_count_gte: votes })),
    reset: () => change(() => DEFAULT_FEEDS[type]),
  };
}
