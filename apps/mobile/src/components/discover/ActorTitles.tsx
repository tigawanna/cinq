import type { MediaResult, Person } from "@cinq/tmdb";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { FlatList, Pressable, StyleSheet, Text, View, type ListRenderItem } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { MediaCard } from "@/components/tmdb/MediaCard";
import { toApiError } from "@/data-access-layer/tmdb/live-queries";
import { prefetchVisibleTitles } from "@/data-access-layer/tmdb/prefetch";
import { filmographyQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";
import { useDiscoverStore } from "@/store/discover-store";
import { ACTOR_SORTS, actorTitles, DEFAULT_ACTOR_VIEW, type ActorView } from "./actor-titles";
import { PersonPhoto } from "./PersonPhoto";

const NOUN = { all: "title", movie: "movie", tv: "show" } as const;

const countOf = (count: number, show: ActorView["show"]) => `${count} ${NOUN[show]}${count === 1 ? "" : "s"}`;

/** The movies and shows one actor has been in, together. */
export function ActorTitles({
  actor,
  columns,
  itemWidth,
  gap,
  orientation,
}: {
  actor: Person;
  columns: number;
  itemWidth: number;
  gap: number;
  orientation: ListOrientation;
}) {
  const bottomInset = useFloatingTabBarInset();
  const view = useDiscoverStore((state) => state.actorView);
  const setView = useDiscoverStore((state) => state.setActorView);
  const { data, error, isPending, refetch } = useQuery(filmographyQueryOptions(actor.id));
  const all = data?.results;
  const titles = useMemo(() => actorTitles(all ?? [], view), [all, view]);

  const renderItem = useCallback<ListRenderItem<MediaResult>>(
    ({ item }) => <MediaCard item={item} width={itemWidth} orientation={orientation} showMediaType />,
    [itemWidth, orientation],
  );

  const sortLabel = ACTOR_SORTS.find((sort) => sort.value === view.sort)?.label;
  let list;
  if (isPending) list = <LoadingScreen />;
  else if (!all) list = <ErrorScreen error={toApiError(error)} onRetry={() => void refetch()} />;
  else {
    list = (
      <FlatList
        // Changing numColumns needs a new list, and another order starts at the top.
        key={`${orientation}-${columns}-${view.show}-${view.sort}`}
        data={titles}
        keyExtractor={(item) => `${item.media_type}:${item.id}`}
        renderItem={renderItem}
        {...prefetchVisibleTitles}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap } : undefined}
        contentContainerStyle={[titles.length > 0 && styles.content, { flexGrow: 1, gap, paddingBottom: bottomInset }]}
        ListEmptyComponent={
          all.length === 0 ? (
            <EmptyScreen title="No titles yet" message={`TMDB doesn't list a movie or show with ${actor.name}.`} />
          ) : (
            <EmptyScreen
              title={view.show === "movie" ? "No movies" : "No shows"}
              message={`${actor.name} has only been in ${view.show === "movie" ? "shows" : "movies"}.`}
              actionLabel="Show everything"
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
        accessibilityLabel={`Clear ${actor.name}`}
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
