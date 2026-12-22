import { useInfiniteQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { FlatList, StyleSheet, View, type ListRenderItem } from "react-native";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { Spinner } from "@/components/shared/ui/Spinner";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { MediaCard } from "@/components/tmdb/MediaCard";
import { toApiError } from "@/data-access-layer/tmdb/live-queries";
import { searchInfiniteQueryOptions } from "@/data-access-layer/tmdb/query-options";
import type { MediaSummary, MediaType } from "@/data-access-layer/tmdb/types";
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
  const search = useInfiniteQuery(searchInfiniteQueryOptions(query, type));

  const items = useMemo(() => {
    const seen = new Set<string>();
    const rows: MediaSummary[] = [];
    for (const page of search.data?.pages ?? []) {
      for (const item of page.results) {
        // Search endpoints can omit media_type when scoped to one type.
        const row = { ...item, media_type: item.media_type ?? type } as MediaSummary;
        const key = `${row.media_type}:${row.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          rows.push(row);
        }
      }
    }
    return rows;
  }, [search.data, type]);

  const renderItem = useCallback<ListRenderItem<MediaSummary>>(
    ({ item }) => <MediaCard item={item} width={itemWidth} orientation={orientation} />,
    [itemWidth, orientation],
  );

  if (search.isPending) return <LoadingScreen label={`Searching “${query}”…`} />;
  if (search.isError && items.length === 0) {
    return <ErrorScreen error={toApiError(search.error)} onRetry={() => void search.refetch()} />;
  }

  return (
    <FlatList
      key={`search-${orientation}-${columns}`}
      data={items}
      keyExtractor={(item) => `${item.media_type}:${item.id}`}
      renderItem={renderItem}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? { gap } : undefined}
      contentContainerStyle={[styles.content, { gap, paddingBottom: bottomInset }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onEndReachedThreshold={1.5}
      onEndReached={() => {
        if (search.hasNextPage && !search.isFetchingNextPage) void search.fetchNextPage();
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
          title="No results"
          message={`Nothing matched “${query}”.`}
          hint="Check the spelling, or switch between Movies and Shows."
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 8, flexGrow: 1 },
  footer: { paddingVertical: 24, alignItems: "center" },
});
