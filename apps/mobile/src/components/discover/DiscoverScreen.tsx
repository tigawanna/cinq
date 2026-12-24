import { useDebouncedValue } from "@tanstack/react-pacer/debouncer";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { tabEntering } from "@/components/shared/ui/tab-transition";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { signOutUser } from "@/data-access-layer/auth/auth-api";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useResponsiveListView } from "@/hooks/use-responsive-list-view";
import { activeFilterCount, useDiscoverStore } from "@/store/discover-store";
import { useCatalogueAccess } from "@/store/data-source-store";
import { TmdbSetupScreen } from "@/components/tmdb/TmdbSetupScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { changedActorFilters } from "./actor-titles";
import { ActorFiltersSheet } from "./ActorFiltersSheet";
import { ActorTitles } from "./ActorTitles";
import { DiscoverFiltersSheet } from "./DiscoverFiltersSheet";
import { DiscoverHeader } from "./DiscoverHeader";
import { DiscoverList } from "./DiscoverList";
import { FeedSummary } from "./FeedSummary";
import { PeopleResults } from "./PeopleResults";
import { SearchResults } from "./SearchResults";

/** Nothing is queried until the phone has a way to reach TMDB. */
export function DiscoverScreen() {
  const { colors } = useAppTheme();
  const access = useCatalogueAccess();
  if (access === "needs_key") return <TmdbSetupScreen />;
  if (access === "loading") return <View style={[styles.container, { backgroundColor: colors.surface }]} />;
  return <Discover />;
}

/**
 * The catalogue: Movies, Shows and Actors, search, a filter sheet and a responsive
 * poster grid of the latest titles, or of what one actor has been in.
 */
function Discover() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { user, available } = useAuthUser();
  const { tab, movedRight, feeds, query, queryClears, actor, actorView, setTab, resetFeed, setQuery, clearQuery } =
    useDiscoverStore();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const list = useResponsiveListView({ key: "discover" });
  const reduceMotion = useReducedMotion();

  const [settledQuery] = useDebouncedValue(query, { wait: 350 });
  const debouncedQuery = settledQuery.trim();
  // Not the settled text alone: emptying the box brings the titles back at once.
  const searching = debouncedQuery.length >= 2 && query.trim().length >= 2;
  const filterCount = tab === "person" ? changedActorFilters(actorView) : activeFilterCount(feeds[tab]);
  const closeFilters = () => setFiltersOpen(false);
  const layout = { columns: list.columns, itemWidth: list.itemWidth, gap: list.gap, orientation: list.orientation };

  let body;
  if (list.isLoadingOrientation) body = <LoadingScreen />;
  else if (tab === "person") {
    if (searching) body = <PeopleResults query={debouncedQuery} />;
    else if (actor) body = <ActorTitles key={actor.id} actor={actor} {...layout} />;
    else {
      body = (
        <EmptyScreen
          icon="person"
          title="Who do you want to watch?"
          message="Search an actor to see their movies and shows, then save the ones you like."
        />
      );
    }
  } else if (searching) body = <SearchResults query={debouncedQuery} type={tab} {...layout} />;
  else {
    body = (
      <DiscoverList
        type={tab}
        feed={feeds[tab]}
        {...layout}
        hasActiveFilters={filterCount > 0}
        onResetFilters={() => resetFeed(tab)}
      />
    );
  }

  let filters;
  if (filtersOpen && tab !== "person") filters = <DiscoverFiltersSheet type={tab} onDismiss={closeFilters} />;
  else if (filtersOpen && actor) filters = <ActorFiltersSheet actor={actor} onDismiss={closeFilters} />;

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <DiscoverHeader
        tab={tab}
        onTabChange={setTab}
        query={query}
        onQueryChange={setQuery}
        onQueryClear={clearQuery}
        queryClears={queryClears}
        canFilter={!searching && (tab !== "person" || actor !== null)}
        summary={searching || tab === "person" ? null : <FeedSummary type={tab} feed={feeds[tab]} />}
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
        key={tab}
        entering={tabEntering(movedRight, reduceMotion)}
        style={styles.body}
      >
        {body}
      </Animated.View>

      {filters}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { flex: 1 },
});
