import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { mediaTypeEntering } from "@/components/shared/ui/media-type-transition";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { signOutUser } from "@/data-access-layer/auth/auth-api";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useResponsiveListView } from "@/hooks/use-responsive-list-view";
import { activeFilterCount, useDiscoverStore } from "@/store/discover-store";
import { useCatalogueAccess } from "@/store/data-source-store";
import { TmdbSetupScreen } from "@/components/tmdb/TmdbSetupScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { DiscoverFiltersSheet } from "./DiscoverFiltersSheet";
import { DiscoverHeader } from "./DiscoverHeader";
import { DiscoverList } from "./DiscoverList";
import { SearchResults } from "./SearchResults";

/** The landing screen. Nothing is queried until the phone has a way to reach TMDB. */
export function DiscoverScreen() {
  const { colors } = useAppTheme();
  const access = useCatalogueAccess();
  if (access === "needs_key") return <TmdbSetupScreen />;
  if (access === "loading") return <View style={[styles.container, { backgroundColor: colors.surface }]} />;
  return <Discover />;
}

/**
 * The catalogue: Movies/Shows segments, search, a filter
 * sheet and a responsive poster grid of the latest titles.
 */
function Discover() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { user, available } = useAuthUser();
  const { mediaType, feeds, query, setMediaType, setFeed, resetFeed, setQuery } = useDiscoverStore();
  const feed = feeds[mediaType];
  const [filtersOpen, setFiltersOpen] = useState(false);
  const list = useResponsiveListView({ key: "discover" });
  const reduceMotion = useReducedMotion();

  const [settledQuery] = useDebouncedValue(query, { wait: 350 });
  const debouncedQuery = settledQuery.trim();
  const searching = debouncedQuery.length >= 2;
  const filterCount = activeFilterCount(feed);

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <DiscoverHeader
        mediaType={mediaType}
        onMediaTypeChange={setMediaType}
        query={query}
        onQueryChange={setQuery}
        searching={searching}
        feed={feed}
        filterCount={filterCount}
        onOpenFilters={() => setFiltersOpen(true)}
        orientation={list.orientation}
        onToggleOrientation={list.toggleOrientation}
        account={{
          available,
          user: user ? { displayName: user.displayName, email: user.email } : null,
          onSignIn: () => router.push("/signin"),
          onSignOut: () => void signOutUser(),
        }}
      />

      <Animated.View
        // Remount per tab so the feed slides in from the side of the tab you picked.
        key={mediaType}
        entering={mediaTypeEntering(mediaType, reduceMotion)}
        style={styles.body}
      >
        {list.isLoadingOrientation ? (
          <LoadingScreen />
        ) : searching ? (
          <SearchResults
            query={debouncedQuery}
            type={mediaType}
            columns={list.columns}
            itemWidth={list.itemWidth}
            gap={list.gap}
            orientation={list.orientation}
          />
        ) : (
          <DiscoverList
            type={mediaType}
            feed={feed}
            columns={list.columns}
            itemWidth={list.itemWidth}
            gap={list.gap}
            orientation={list.orientation}
            hasActiveFilters={filterCount > 0}
            onResetFilters={() => resetFeed(mediaType)}
          />
        )}
      </Animated.View>

      <DiscoverFiltersSheet
        visible={filtersOpen}
        type={mediaType}
        feed={feed}
        onApply={(next) => setFeed(mediaType, next)}
        onDismiss={() => setFiltersOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { flex: 1 },
});
