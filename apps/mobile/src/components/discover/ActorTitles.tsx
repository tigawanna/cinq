import type { MediaResult, Person } from "@cinq/tmdb";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { GridList } from "@/components/shared/ui/GridList";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { MediaCard } from "@/components/tmdb/MediaCard";
import { toApiError } from "@/data-access-layer/tmdb/live-queries";
import { prefetchTitles } from "@/data-access-layer/tmdb/prefetch";
import { filmographyQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import type { ListOrientation, PosterLayout } from "@/hooks/use-responsive-list-view";
import { t } from "@/locales/text";
import { useDiscoverStore } from "@/store/discover-store";
import { ACTOR_SORTS, actorTitles, DEFAULT_ACTOR_VIEW, type ActorView } from "./actor-titles";
import { PersonPhoto } from "./PersonPhoto";

function countOf(count: number, show: ActorView["show"]): string {
  if (show === "all") return t("common.titles", { count });
  return show === "movie" ? t("common.movieCount", { count }) : t("common.showCount", { count });
}

/** The movies and shows one actor has been in, together. */
export function ActorTitles({
  actor,
  layout,
  orientation,
}: {
  actor: Person;
  layout: PosterLayout;
  orientation: ListOrientation;
}) {
  const bottomInset = useFloatingTabBarInset();
  const onScroll = useTabBarScroll(bottomInset);
  const view = useDiscoverStore((state) => state.actorView);
  const setView = useDiscoverStore((state) => state.setActorView);
  const { data, error, isPending, refetch } = useQuery(filmographyQueryOptions(actor.id));
  const all = data?.results;
  const titles = useMemo(() => actorTitles(all ?? [], view), [all, view]);

  const renderItem = useCallback(
    (item: MediaResult) => <MediaCard item={item} posterSize={layout.posterSize} orientation={orientation} showMediaType />,
    [layout.posterSize, orientation],
  );

  const sortLabel = ACTOR_SORTS.find((sort) => sort.value === view.sort)?.label;
  let list;
  if (isPending) list = <LoadingScreen />;
  else if (!all) list = <ErrorScreen error={toApiError(error)} onRetry={() => void refetch()} />;
  else {
    list = (
      <GridList
        layout={layout}
        // Another order starts at the top.
        startKey={`${view.show}-${view.sort}`}
        data={titles}
        keyExtractor={(item) => `${item.media_type}:${item.id}`}
        renderItem={renderItem}
        onRest={prefetchTitles}
        onScroll={onScroll}
        contentContainerStyle={[titles.length > 0 && styles.content, { flexGrow: 1, paddingBottom: bottomInset }]}
        ListEmptyComponent={
          all.length === 0 ? (
            <EmptyScreen title={t("discover.noTitlesYet")} message={t("discover.actorNoTitles", { name: actor.name })} />
          ) : (
            <EmptyScreen
              title={view.show === "movie" ? t("discover.noMovies") : t("discover.noShows")}
              message={view.show === "movie"
                  ? t("discover.actorOnlyShows", { name: actor.name })
                  : t("discover.actorOnlyMovies", { name: actor.name })
              }
              actionLabel={t("discover.showEverything")}
              onAction={() => setView({ show: DEFAULT_ACTOR_VIEW.show })}
            />
          )
        }
      />
    );
  }

  return (
    <View style={styles.container}>
      <ActorBar
        actor={actor}
        detail={[all ? countOf(titles.length, view.show) : undefined, sortLabel].filter(Boolean).join(" · ")}
      />
      {list}
    </View>
  );
}

function ActorBar({ actor, detail }: { actor: Person; detail: string }) {
  const { colors } = useAppTheme();
  const setActor = useDiscoverStore((state) => state.setActor);
  return (
    <View style={[styles.bar, { backgroundColor: colors.surfaceContainerLow }]}>
      <PersonPhoto path={actor.profile_path} size={44} />
      <View style={styles.barText}>
        <Text numberOfLines={1} accessibilityRole="header" style={[styles.name, { color: colors.onSurface }]}>
          {actor.name}
        </Text>
        <Text numberOfLines={1} style={[styles.detail, { color: colors.onSurfaceVariant }]}>
          {detail}
        </Text>
      </View>
      <Pressable
        onPress={() => setActor(null)}
        accessibilityRole="button"
        accessibilityLabel={t("discover.clearActor", { name: actor.name })}
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
        style={styles.clear}
      >
        <AppIcon name="close" size={22} color={colors.onSurfaceVariant} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 8 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 12,
    marginBottom: 4,
    paddingLeft: 10,
    paddingVertical: 6,
    borderRadius: 28,
  },
  barText: { flex: 1, gap: 1 },
  name: { fontSize: 16, fontWeight: "700" },
  detail: { fontSize: 13 },
  clear: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
});
