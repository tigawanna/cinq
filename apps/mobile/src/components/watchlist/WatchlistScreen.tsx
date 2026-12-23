import { useRouter } from "expo-router";
import { useCallback, useMemo } from "react";
import { FlatList, StyleSheet, Text, View, type ListRenderItem } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { mediaTypeEntering } from "@/components/shared/ui/media-type-transition";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { MediaTypeTabs } from "@/components/shared/ui/MediaTypeTabs";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { MediaCard } from "@/components/tmdb/MediaCard";
import type { WatchlistItem } from "@/data-access-layer/watchlist/db";
import { useWatchlist } from "@/data-access-layer/watchlist/use-watchlist";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useResponsiveListView } from "@/hooks/use-responsive-list-view";
import { useDiscoverStore } from "@/store/discover-store";
import type { MediaLike } from "@/types/unified-media";

type WatchlistRow = MediaLike & { key: string };

function toRow(item: WatchlistItem): WatchlistRow {
  return {
    key: item.key,
    id: item.id,
    media_type: item.media_type,
    poster_path: item.poster_path,
    backdrop_path: item.backdrop_path,
    title: item.title,
    release_date: item.release_date ?? undefined,
    vote_average: item.vote_average ?? undefined,
  };
}

/** Titles saved on this device, split by the same Movies/Shows choice as Discover. */
export function WatchlistScreen() {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const bottomInset = useFloatingTabBarInset();
  const { status, items, error, retry } = useWatchlist();
  const mediaType = useDiscoverStore((s) => s.mediaType);
  const setMediaType = useDiscoverStore((s) => s.setMediaType);
  // Shares the grid/list choice with Discover.
  const list = useResponsiveListView({ key: "discover" });
  const reduceMotion = useReducedMotion();

  const rows = useMemo(
    () => items.filter((item) => item.media_type === mediaType).map(toRow),
    [items, mediaType],
  );
  const noun = mediaType === "movie" ? "movie" : "show";

  const renderItem = useCallback<ListRenderItem<WatchlistRow>>(
    ({ item }) => <MediaCard item={item} width={list.itemWidth} orientation={list.orientation} />,
    [list.itemWidth, list.orientation],
  );

  let body: React.ReactNode;
  if (status === "loading" || list.isLoadingOrientation) {
    body = <LoadingScreen label="Loading your watchlist…" />;
  } else if (status === "error") {
    body = (
      <EmptyScreen
        icon="close"
        title="Couldn't open your watchlist"
        message="It's stored on this phone. Try again, or restart the app."
        hint={error?.message}
        actionLabel="Retry"
        onAction={() => void retry()}
      />
    );
  } else {
    body = (
      <FlatList
        key={`${list.orientation}-${list.columns}`}
        data={rows}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        numColumns={list.columns}
        columnWrapperStyle={list.columns > 1 ? { gap: list.gap } : undefined}
        contentContainerStyle={[styles.content, { gap: list.gap, paddingBottom: bottomInset }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <EmptyScreen
            icon="bookmark_border"
            title={`No saved ${noun}s yet`}
            message={`Tap Save on any ${noun} to add it here.`}
            actionLabel="Discover"
            onAction={() => router.navigate("/")}
          />
        }
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={[styles.header, { paddingTop: top + 16 }]}>
        <MediaTypeTabs value={mediaType} onChange={setMediaType} />
        {status === "ready" ? (
          <Text style={[styles.count, { color: colors.onSurfaceVariant }]}>
            {rows.length} saved {noun}
            {rows.length === 1 ? "" : "s"}
          </Text>
        ) : null}
      </View>
      <Animated.View key={mediaType} entering={mediaTypeEntering(mediaType, reduceMotion)} style={styles.body}>
        {body}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 8, gap: 6 },
  count: { fontSize: 14, paddingHorizontal: 4 },
  body: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 8, flexGrow: 1 },
});
