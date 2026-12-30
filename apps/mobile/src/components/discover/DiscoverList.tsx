/**
 * The poster grid is React Native (GridList + expo-image), not a Compose
 * LazyColumn:
 * - GridList only draws the rows around what is in view, and `onEndReached` drives
 *   `fetchNextPage` from the live infinite query directly.
 * - expo-image gives a shared memory/disk cache; a Compose
 *   list hosting hundreds of posters would need every image to cross the
 *   RN <-> Compose boundary.
 * - GridList + the responsive hook reflow when the window changes, and keep your place.
 * Compose (Expo UI) is used for the chrome around it: app bar, segmented tabs,
 * search field, chips, bottom sheet, loading indicator and buttons.
 */
import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { useCallback } from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { GridList, type GridListRef } from "@/components/shared/ui/GridList";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { Spinner } from "@/components/shared/ui/Spinner";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { prefetchTitles } from "@/data-access-layer/tmdb/prefetch";
import { MediaCard } from "@/components/tmdb/MediaCard";
import type { DiscoverFeed, DiscoverRow } from "@/data-access-layer/tmdb/collections";
import { useDiscoverFeed } from "@/data-access-layer/tmdb/live-queries";
import type { MediaType } from "@cinq/tmdb";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useStartAtTop } from "@/hooks/use-start-at-top";
import type { ListOrientation, PosterLayout } from "@/hooks/use-responsive-list-view";
import { t } from "@/locales/text";

interface DiscoverListProps {
  type: MediaType;
  feed: DiscoverFeed;
  layout: PosterLayout;
  orientation: ListOrientation;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}

export function DiscoverList({
  type,
  feed,
  layout,
  orientation,
  hasActiveFilters,
  onResetFilters,
}: DiscoverListProps) {
  const { colors } = useAppTheme();
  const bottomInset = useFloatingTabBarInset();
  const onScroll = useTabBarScroll(bottomInset);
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

  const listRef = useStartAtTop<GridListRef>(JSON.stringify(settledFeed), !isLoading && !arePrevious);

  const renderItem = useCallback(
    (item: DiscoverRow) => <MediaCard item={item} posterSize={layout.posterSize} orientation={orientation} />,
    [layout.posterSize, orientation],
  );

  const onEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage && !isSyncError && !arePrevious) void fetchNextPage();
  }, [arePrevious, fetchNextPage, hasNextPage, isFetchingNextPage, isSyncError]);

  if (isLoading && items.length === 0) {
    return <LoadingScreen label={type === "movie" ? t("discover.findingMovies") : t("discover.findingShows")} />;
  }

  if (isLoadingError && items.length === 0) {
    return <ErrorScreen error={error} onRetry={() => void retry()} />;
  }

  const isMovie = type === "movie";
  const footer = isFetchingNextPage ? (
    <View style={styles.footer}>
      <Spinner size="small" />
    </View>
  ) : isSyncError && error ? (
    <View style={styles.footer}>
      <Text style={[styles.footerText, { color: colors.onSurfaceVariant }]}>
        {error.isRateLimited
          ? error.retryAfter
            ? t("discover.slowDownFor", { seconds: error.retryAfter })
            : t("discover.slowDown")
          : t("discover.couldntLoadMoreTitles")}
      </Text>
      <ActionButton label={t("common.retry")} variant="text" onPress={() => void retry()} />
    </View>
  ) : !hasNextPage && !arePrevious && items.length > 0 ? (
    <View style={styles.footer}>
      <Text style={[styles.footerText, { color: colors.outline }]}>{t("discover.youveReachedTheEnd")}</Text>
    </View>
  ) : undefined;

  return (
    <GridList
      ref={listRef}
      layout={layout}
      data={items}
      keyExtractor={(item) => item.key}
      renderItem={renderItem}
      onRest={prefetchTitles}
      onScroll={onScroll}
      contentContainerStyle={[items.length > 0 ? styles.content : styles.empty, { paddingBottom: bottomInset }]}
      onEndReached={onEndReached}
      onEndReachedThreshold={1.5}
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
              ? isMovie
                ? t("discover.noMoviesFit")
                : t("discover.noShowsFit")
              : isMovie
                ? t("discover.noMoviesNow")
                : t("discover.noShowsNow")
          }
          message={
            hasActiveFilters
              ? t("discover.noFitHint")
              : t("discover.pullDownToCheckAgain")
          }
          actionLabel={hasActiveFilters ? t("discover.resetFilters") : undefined}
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
