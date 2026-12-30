import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { GridList, type GridListRef } from "@/components/shared/ui/GridList";
import { Spinner } from "@/components/shared/ui/Spinner";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { prefetchTitles } from "@/data-access-layer/tmdb/prefetch";
import { MediaCard } from "@/components/tmdb/MediaCard";
import { toApiError } from "@/data-access-layer/tmdb/live-queries";
import { searchInfiniteQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { useStartAtTop } from "@/hooks/use-start-at-top";
import { useDiscoverStore } from "@/store/discover-store";
import type { MediaResult, MediaType } from "@cinq/tmdb";
import type { ListOrientation, PosterLayout } from "@/hooks/use-responsive-list-view";
import { t } from "@/locales/text";

interface SearchResultsProps {
  query: string;
  type: MediaType;
  layout: PosterLayout;
  orientation: ListOrientation;
}

/** Search within the current tab (movies or shows). Plain infinite query; see query-options.ts. */
export function SearchResults({ query, type, layout, orientation }: SearchResultsProps) {
  const bottomInset = useFloatingTabBarInset();
  const onScroll = useTabBarScroll(bottomInset);
  const search = useInfiniteQuery({
    ...searchInfiniteQueryOptions(query, type),
    // While you type on, the last results stay until the new ones are here. This remounts per type.
    placeholderData: keepPreviousData,
  });
  const listRef = useStartAtTop<GridListRef>(query, !search.isPending && !search.isPlaceholderData);

  const setTab = useDiscoverStore((s) => s.setTab);
  const other: MediaType = type === "movie" ? "tv" : "movie";
  const isMovie = type === "movie";

  const items = useMemo(() => {
    const seen = new Set<string>();
    const rows: MediaResult[] = [];
    for (const page of search.data?.pages ?? []) {
      for (const item of page.results) {
        // Search endpoints can omit media_type when scoped to one type.
        const row = { ...item, media_type: item.media_type ?? type } as MediaResult;
        const key = `${row.media_type}:${row.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          rows.push(row);
        }
      }
    }
    return rows;
  }, [search.data, type]);

  const renderItem = useCallback(
    (item: MediaResult) => <MediaCard item={item} posterSize={layout.posterSize} orientation={orientation} />,
    [layout.posterSize, orientation],
  );

  if (search.isPending || (search.isPlaceholderData && items.length === 0)) return <LoadingScreen label={t("discover.searching", { query })} />;
  if (search.isError && items.length === 0) {
    return <ErrorScreen error={toApiError(search.error)} onRetry={() => void search.refetch()} />;
  }

  return (
    <GridList
      ref={listRef}
      layout={layout}
      data={items}
      keyExtractor={(item) => `${item.media_type}:${item.id}`}
      renderItem={renderItem}
      onRest={prefetchTitles}
      onScroll={onScroll}
      contentContainerStyle={[items.length > 0 ? styles.content : styles.empty, { paddingBottom: bottomInset }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onEndReachedThreshold={1.5}
      onEndReached={() => {
        if (search.hasNextPage && !search.isFetchingNextPage && !search.isPlaceholderData) void search.fetchNextPage();
      }}
      ListFooterComponent={
        search.isFetchingNextPage ? (
          <View style={styles.footer}>
            <Spinner size="small" />
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        <EmptyScreen
          icon="search"
          title={isMovie ? t("discover.noMoviesMatch", { query }) : t("discover.noShowsMatch", { query })}
          message={isMovie ? t("discover.lookInShows") : t("discover.lookInMovies")}
          actionLabel={isMovie ? t("discover.searchShows") : t("discover.searchMovies")}
          onAction={() => setTab(other)}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 8, flexGrow: 1 },
  empty: { flexGrow: 1 },
  footer: { paddingVertical: 24, alignItems: "center" },
});
