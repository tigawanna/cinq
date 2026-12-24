import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { FlatList, StyleSheet, View, type ListRenderItem } from "react-native";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { Spinner } from "@/components/shared/ui/Spinner";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { prefetchVisibleTitles } from "@/data-access-layer/tmdb/prefetch";
import { MediaCard } from "@/components/tmdb/MediaCard";
import { toApiError } from "@/data-access-layer/tmdb/live-queries";
import { searchInfiniteQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { useStartAtTop } from "@/hooks/use-start-at-top";
import { useDiscoverStore } from "@/store/discover-store";
import type { MediaResult, MediaType } from "@cinq/tmdb";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";

interface SearchResultsProps {
  query: string;
  type: MediaType;
  columns: number;
  itemWidth: number;
  gap: number;
  orientation: ListOrientation;
}

/** Search within the current tab (movies or shows). Plain infinite query; see query-options.ts. */
export function SearchResults({ query, type, columns, itemWidth, gap, orientation }: SearchResultsProps) {
  const bottomInset = useFloatingTabBarInset();
  const search = useInfiniteQuery({
    ...searchInfiniteQueryOptions(query, type),
    // While you type on, the last results stay until the new ones are here. This remounts per type.
    placeholderData: keepPreviousData,
  });
  const listRef = useStartAtTop<MediaResult>(query, !search.isPending && !search.isPlaceholderData);

  const setMediaType = useDiscoverStore((s) => s.setMediaType);
  const other: MediaType = type === "movie" ? "tv" : "movie";
  const otherLabel = other === "movie" ? "movies" : "shows";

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

  const renderItem = useCallback<ListRenderItem<MediaResult>>(
    ({ item }) => <MediaCard item={item} width={itemWidth} orientation={orientation} />,
    [itemWidth, orientation],
  );

  if (search.isPending || (search.isPlaceholderData && items.length === 0)) return <LoadingScreen label={`Searching “${query}”…`} />;
  if (search.isError && items.length === 0) {
    return <ErrorScreen error={toApiError(search.error)} onRetry={() => void search.refetch()} />;
  }

  return (
    <FlatList
      ref={listRef}
      key={`search-${orientation}-${columns}`}
      data={items}
      keyExtractor={(item) => `${item.media_type}:${item.id}`}
      renderItem={renderItem}
      {...prefetchVisibleTitles}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? { gap } : undefined}
      contentContainerStyle={[items.length > 0 ? styles.content : styles.empty, { gap, paddingBottom: bottomInset }]}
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
          title={`No ${type === "movie" ? "movies" : "shows"} match “${query}”`}
          message={`Check the spelling, or look for it in ${otherLabel} instead.`}
          actionLabel={`Search ${otherLabel}`}
          onAction={() => setMediaType(other)}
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
