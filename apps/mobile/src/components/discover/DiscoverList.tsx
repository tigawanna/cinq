/**
 * The poster grid is React Native (FlatList + expo-image), not a Compose
 * LazyColumn:
 * - FlatList virtualizes + recycles RN views and `onEndReached` drives
 *   `fetchNextPage` from the live infinite query directly.
 * - expo-image gives a shared memory/disk cache and recycling keys; a Compose
 *   list hosting hundreds of posters would need every image to cross the
 *   RN <-> Compose boundary.
 * - `numColumns` + the responsive hook reflow on rotation/tablets for free.
 * Compose (Expo UI) is used for the chrome around it: app bar, segmented tabs,
 * search field, chips, bottom sheet, loading indicator and buttons.
 */
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { useCallback } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View, type ListRenderItem } from "react-native";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { Spinner } from "@/components/shared/ui/Spinner";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { prefetchVisibleTitles } from "@/data-access-layer/tmdb/prefetch";
import { MediaCard } from "@/components/tmdb/MediaCard";
import type { DiscoverFeed, DiscoverRow } from "@/data-access-layer/tmdb/collections";
import { useDiscoverFeed } from "@/data-access-layer/tmdb/live-queries";
import type { MediaType } from "@cinq/tmdb";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useStartAtTop } from "@/hooks/use-start-at-top";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";

interface DiscoverListProps {
  type: MediaType;
  feed: DiscoverFeed;
  columns: number;
  itemWidth: number;
  gap: number;
  orientation: ListOrientation;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export function DiscoverList({
  type,
  feed,
  columns,
  itemWidth,
  gap,
  orientation,
  hasActiveFilters,
  onResetFilters,
}: DiscoverListProps) {
  const { colors } = useAppTheme();
  const bottomInset = useFloatingTabBarInset();
  // Filters apply as you tap them, so a few quick taps are one request. This remounts per type.
  const [settledFeed] = useDebouncedValue(feed, { wait: 400 });
  const {
    items,
    arePrevious,
    isLoading,
    isLoadingError,
    isSyncError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isRefreshing,
    refresh,
    retry,
  } = useDiscoverFeed(type, settledFeed);

  const listRef = useStartAtTop<DiscoverRow>(JSON.stringify(settledFeed), !isLoading && !arePrevious);

  const renderItem = useCallback<ListRenderItem<DiscoverRow>>(
    ({ item }) => <MediaCard item={item} width={itemWidth} orientation={orientation} />,
    [itemWidth, orientation],
  );

  const onEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage && !isSyncError && !arePrevious) void fetchNextPage();
  }, [arePrevious, fetchNextPage, hasNextPage, isFetchingNextPage, isSyncError]);

  if (isLoading && items.length === 0) {
    return <LoadingScreen label={type === "movie" ? "Finding movies…" : "Finding shows…"} />;
  }

  if (isLoadingError && items.length === 0) {
    return <ErrorScreen error={error} onRetry={() => void retry()} />;
  }

  const noun = type === "movie" ? "movies" : "shows";
  const footer = isFetchingNextPage ? (
    <View style={styles.footer}>
      <Spinner size="small" />
    </View>
  ) : isSyncError && error ? (
    <View style={styles.footer}>
      <Text style={[styles.footerText, { color: colors.onSurfaceVariant }]}>
        {error.isRateLimited
          ? `Slow down a little${error.retryAfter ? `, try again in ${error.retryAfter}s` : ""}.`
          : "Couldn't load more titles."}
      </Text>
      <ActionButton label="Retry" variant="text" onPress={() => void retry()} />
    </View>
  ) : !hasNextPage && !arePrevious && items.length > 0 ? (
    <View style={styles.footer}>
      <Text style={[styles.footerText, { color: colors.outline }]}>You&apos;ve reached the end</Text>
    </View>
  ) : undefined;

  return (
    <FlatList
      ref={listRef}
      // Changing numColumns requires a fresh FlatList.
      key={`${orientation}-${columns}`}
      data={items}
      keyExtractor={(item) => item.key}
      renderItem={renderItem}
      {...prefetchVisibleTitles}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? { gap } : undefined}
      contentContainerStyle={[items.length > 0 ? styles.content : styles.empty, { gap, paddingBottom: bottomInset }]}
      onEndReached={onEndReached}
      onEndReachedThreshold={1.5}
      removeClippedSubviews
      windowSize={11}
      initialNumToRender={orientation === "grid" ? columns * 4 : 8}
      showsVerticalScrollIndicator={false}
      keyboardDismissMode="on-drag"
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={() => void refresh()}
          colors={[colors.primary]}
          tintColor={colors.primary}
          progressBackgroundColor={colors.surfaceContainerHigh}
        />
      }
      ListFooterComponent={footer}
      ListEmptyComponent={
        <EmptyScreen
          icon={hasActiveFilters ? "tune" : type}
          title={
            hasActiveFilters
              ? `No ${noun} fit those filters`
              : `No ${noun} right now`
          }
          message={
            hasActiveFilters
              ? "Loosen one or two, or clear them all and start over."
              : "Pull down to check again."
          }
          actionLabel={hasActiveFilters ? "Reset filters" : undefined}
          onAction={hasActiveFilters ? onResetFilters : undefined}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 8, flexGrow: 1 },
  empty: { flexGrow: 1 },
  footer: { paddingVertical: 24, alignItems: "center", gap: 8 },
  footerText: { fontSize: 13 },
});
