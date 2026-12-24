import { useMutation } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { useListsDb } from "@/data-access-layer/event-sourced-sqlite/provider";
import type { ReadyCount } from "@/data-access-layer/event-sourced-sqlite/progress/progress-rows";
import { useReadyCounts } from "@/data-access-layer/event-sourced-sqlite/progress/queries";
import type { WatchlistSummary } from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import { createWatchlistMutation, useWatchlists } from "@/data-access-layer/event-sourced-sqlite/watchlist-queries";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { formatAgo } from "@/lib/format-ago";
import { countTitles } from "./list-view-options";
import { ListNameDialog } from "./ListNameDialog";
import { PosterStack } from "./PosterStack";

/** Only once: after that, going to the empty lists is a choice. */
let hasOpened = false;

/** The Lists tab, where the app opens: every watchlist on this phone. */
export function ListsScreen() {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const bottomInset = useFloatingTabBarInset();
  const db = useListsDb();
  const { lists, isLoading } = useWatchlists();
  const readyCounts = useReadyCounts();
  const { mutateAsync: create } = useMutation(createWatchlistMutation(db));
  const [naming, setNaming] = useState(false);
  // Only the default list, with nothing in it yet.
  const untouched = lists.length === 1 && lists[0]?.count === 0;

  // Nothing to see here yet, so start where you can find something.
  useFocusEffect(
    useCallback(() => {
      if (isLoading || hasOpened) return;
      hasOpened = true;
      if (untouched) router.navigate("/discover");
    }, [isLoading, untouched, router]),
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={[styles.header, { paddingTop: top + 16 }]}>
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.onSurface }]}>
          Your lists
        </Text>
        <Pressable
          onPress={() => setNaming(true)}
          accessibilityRole="button"
          android_ripple={{ color: withAlpha(colors.onPrimary, 0.16) }}
          style={[styles.newList, { backgroundColor: colors.primary }]}
        >
          <AppIcon name="add" size={20} color={colors.onPrimary} />
          <Text style={[styles.newListLabel, { color: colors.onPrimary }]}>New list</Text>
        </Pressable>
      </View>

      {isLoading ? (
        <LoadingScreen label="Loading your lists…" />
      ) : untouched ? (
        <EmptyScreen
          icon="bookmark"
          tone="primary"
          title="Your watchlist starts here"
          message="Tap the bookmark on any poster and it waits for you here, stored on this phone."
          actionLabel="Find something to watch"
          onAction={() => router.navigate("/discover")}
        />
      ) : (
        <FlatList
          data={lists}
          extraData={readyCounts}
          keyExtractor={(list) => list.id}
          renderItem={({ item }) => <ListCard list={item} ready={readyCounts.get(item.id)} />}
          contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
          showsVerticalScrollIndicator={false}
        />
      )}

      {naming ? (
        <ListNameDialog
          title="New watchlist"
          submitLabel="Create"
          onSubmit={(name) => create({ name })}
          onDismiss={() => setNaming(false)}
        />
      ) : null}
    </View>
  );
}

function readyText(count: ReadyCount | undefined): string {
  if (!count) return "";
  const parts = [];
  if (count.ready > 0) parts.push(`${count.ready} ready`);
  if (count.in_theatres > 0) parts.push(`${count.in_theatres} in theatres`);
  // Alone it has room to say more.
  if (count.in_theatres === 0) return `${count.ready} ready to watch`;
  return parts.join(" · ");
}

function ListCard({ list, ready }: { list: WatchlistSummary; ready: ReadyCount | undefined }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const nowText = readyText(ready);
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/list/[id]", params: { id: list.id } })}
      accessibilityRole="button"
      accessibilityLabel={[list.name, countTitles(list.count), nowText].filter(Boolean).join(", ")}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      style={[styles.card, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <PosterStack posters={list.posters} />
      <View style={styles.cardText}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>
          {list.name}
        </Text>
        <Text numberOfLines={1} style={[styles.detail, { color: colors.onSurfaceVariant }]}>
          {countTitles(list.count)}
          {list.last_added_at ? ` · Added to ${formatAgo(list.last_added_at).toLowerCase()}` : ""}
        </Text>
        {nowText ? (
          <Text numberOfLines={1} style={[styles.now, { color: colors.primary }]}>
            {nowText}
          </Text>
        ) : null}
      </View>
      <AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: 20,
    paddingRight: 16,
    paddingBottom: 12,
  },
  heading: { fontSize: 28, fontWeight: "700", letterSpacing: -0.4 },
  newList: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 22,
    paddingLeft: 14,
    paddingRight: 18,
    overflow: "hidden",
  },
  newListLabel: { fontSize: 14, fontWeight: "700" },
  content: { paddingHorizontal: 12, paddingTop: 4, gap: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 13,
    paddingLeft: 10,
    paddingRight: 12,
    borderRadius: 20,
    overflow: "hidden",
  },
  cardText: { flex: 1, gap: 4 },
  name: { fontSize: 16, fontWeight: "600" },
  detail: { fontSize: 13 },
  now: { fontSize: 13, fontWeight: "600" },
});
