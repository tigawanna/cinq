import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View, type ListRenderItem } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { OverflowMenu } from "@/components/shared/ui/OverflowMenu";
import { ViewSummary } from "@/components/shared/ui/ViewSummary";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { MediaCard } from "@/components/tmdb/MediaCard";
import { useEventSourcedDb } from "@/data-access-layer/event-sourced/provider";
import {
  DEFAULT_LIST_ID,
  type WatchlistItem,
  type WatchlistSummary,
} from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import {
  deleteWatchlistMutation,
  renameWatchlistMutation,
  useWatchlistItems,
  useWatchlists,
} from "@/data-access-layer/event-sourced/watchlist-queries";
import { prefetchVisibleTitles } from "@/data-access-layer/tmdb/prefetch";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { useResponsiveListView } from "@/hooks/use-responsive-list-view";
import { formatAgo } from "@/lib/format-ago";
import type { MediaLike } from "@/types/unified-media";
import { countTitles, DEFAULT_LIST_VIEW, LIST_SORTS, viewList } from "./list-view-options";
import { ListNameDialog } from "./ListNameDialog";
import { ListViewPanel } from "./ListViewPanel";

type ListRow = MediaLike & { key: string };

function toRow(item: WatchlistItem): ListRow {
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

const SHOWING = { all: "Movies & shows", movie: "Movies", tv: "Shows" } as const;

/** One watchlist: search it, filter and sort it, rename or delete it. */
export function ListDetailScreen({ id }: { id: string }) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const db = useEventSourcedDb();
  const { lists, isLoading } = useWatchlists();
  const list = lists.find((other) => other.id === id);
  const layout = useResponsiveListView({ key: "watchlist", minItemWidth: 100 });
  const { mutateAsync: rename } = useMutation(renameWatchlistMutation(db));
  const remove = useMutation(deleteWatchlistMutation(db));
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/watchlist"));
  const inGrid = layout.orientation === "grid";

  let body: React.ReactNode = null;
  if (isLoading || layout.isLoadingOrientation) body = <LoadingScreen />;
  else if (list) body = <ListTitles list={list} layout={layout} />;
  else if (remove.isIdle) {
    body = (
      <EmptyScreen
        icon="bookmark_border"
        title="This list is gone"
        message="It was deleted from this phone."
        actionLabel="Your lists"
        onAction={() => router.navigate("/watchlist")}
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={[styles.topBar, { paddingTop: top }]}>
        <Pressable
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
          style={styles.topBarButton}
        >
          <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
        </Pressable>
        <View style={styles.heading}>
          {list ? (
            <>
              {/* Never cut off: this is the one place to read a long name in full. */}
              <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
                {list.name}
              </Text>
              <Text numberOfLines={1} style={[styles.facts, { color: colors.onSurfaceVariant }]}>
                {countTitles(list.count)}
                {list.last_added_at ? ` · Added to ${formatAgo(list.last_added_at).toLowerCase()}` : ""}
              </Text>
            </>
          ) : null}
        </View>
        {list ? (
          <View style={styles.menu}>
            <OverflowMenu
              label="List options"
              items={[
                { label: "Rename list", icon: "edit", onPress: () => setDialog("rename") },
                {
                  label: inGrid ? "List view" : "Grid view",
                  icon: inGrid ? "view_list" : "view_module",
                  onPress: layout.toggleOrientation,
                },
                ...(id === DEFAULT_LIST_ID
                  ? []
                  : [
                      {
                        label: "Delete list",
                        icon: "delete" as const,
                        destructive: true,
                        onPress: () => setDialog("delete"),
                      },
                    ]),
              ]}
            />
          </View>
        ) : null}
      </View>

      {body}

      {list && dialog === "rename" ? (
        <ListNameDialog
          title="Rename list"
          submitLabel="Save"
          initialName={list.name}
          onSubmit={(name) => rename({ id, name })}
          onDismiss={() => setDialog(null)}
        />
      ) : null}
      {list && dialog === "delete" ? (
        <Portal>
          <Dialog
            visible
            onDismiss={() => setDialog(null)}
            style={{ backgroundColor: colors.surfaceContainerHigh }}
          >
            <Dialog.Title>Delete “{list.name}”?</Dialog.Title>
            <Dialog.Content>
              <Text style={[styles.dialogText, { color: colors.onSurfaceVariant }]}>
                {list.count > 0
                  ? `The list and its ${countTitles(list.count)} are removed from this phone. Titles in your other lists stay there.`
                  : "The list is removed from this phone."}
              </Text>
              {remove.isError ? (
                <Text style={[styles.dialogText, { color: colors.error }]}>Couldn&apos;t delete it. Try again.</Text>
              ) : null}
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setDialog(null)}>Cancel</Button>
              <Button
                textColor={colors.error}
                disabled={remove.isPending}
                onPress={() => remove.mutate(id, { onSuccess: goBack })}
              >
                Delete
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      ) : null}
    </View>
  );
}

function ListTitles({
  list,
  layout,
}: {
  list: WatchlistSummary;
  layout: ReturnType<typeof useResponsiveListView>;
}) {
  const { colors } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  const router = useRouter();
  const { items, isLoading } = useWatchlistItems(list.id);
  const [search, setSearch] = useState("");
  const [view, setView] = useState(DEFAULT_LIST_VIEW);
  const [panelOpen, setPanelOpen] = useState(false);
  const { orientation, itemWidth, columns, gap } = layout;

  const rows = useMemo(() => viewList(items, view, search).map(toRow), [items, view, search]);
  const narrowed = view.show !== "all" || search.trim() !== "";
  const changed = view.show !== DEFAULT_LIST_VIEW.show || view.sort !== DEFAULT_LIST_VIEW.sort;
  const sortLabel = LIST_SORTS.find((sort) => sort.value === view.sort)?.label;

  const renderItem = useCallback<ListRenderItem<ListRow>>(
    ({ item }) => <MediaCard item={item} width={itemWidth} orientation={orientation} />,
    [itemWidth, orientation],
  );

  if (isLoading) return <LoadingScreen />;
  return (
    <>
      {items.length > 0 ? (
        <View style={styles.controls}>
          <View style={[styles.search, { backgroundColor: colors.surfaceContainerHigh }]}>
            <AppIcon name="search" size={22} color={colors.onSurfaceVariant} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={`Search ${countTitles(list.count)}`}
              placeholderTextColor={colors.onSurfaceVariant}
              accessibilityLabel={`Search ${list.name}`}
              autoCapitalize="none"
              returnKeyType="search"
              style={[styles.searchInput, { color: colors.onSurface }]}
            />
            {search ? (
              <Pressable
                onPress={() => setSearch("")}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <AppIcon name="close" size={20} color={colors.onSurfaceVariant} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => setPanelOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: panelOpen }}
            accessibilityLabel="Filter and sort"
            style={[
              styles.panelButton,
              panelOpen
                ? { backgroundColor: colors.secondaryContainer, borderColor: colors.secondaryContainer }
                : { borderColor: colors.outlineVariant },
            ]}
          >
            <AppIcon name="tune" size={20} color={colors.onSurface} />
            <AppIcon name={panelOpen ? "expand_less" : "expand_more"} size={20} color={colors.onSurface} />
            {changed ? (
              <View style={[styles.dot, { backgroundColor: colors.primary, borderColor: colors.surface }]} />
            ) : null}
          </Pressable>
        </View>
      ) : null}

      <FlatList
        key={`${orientation}-${columns}`}
        data={rows}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        {...prefetchVisibleTitles}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? { gap } : undefined}
        contentContainerStyle={[styles.content, { gap, paddingBottom: bottom + 24 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={
          items.length > 0 ? (
            <View style={styles.listHeader}>
              {panelOpen ? (
                <ListViewPanel
                  items={items}
                  view={view}
                  onChange={setView}
                  orientation={orientation}
                  onOrientationChange={layout.setOrientation}
                />
              ) : null}
              <View style={styles.summary}>
                <ViewSummary
                  parts={narrowed ? [`${rows.length} of ${items.length} match`] : [sortLabel, SHOWING[view.show]]}
                />
              </View>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          items.length === 0 ? (
            <EmptyScreen
              icon="bookmark"
              tone="primary"
              title="Nothing in this list yet"
              message="Tap the bookmark on a poster and tick this list."
              actionLabel="Find something to watch"
              onAction={() => router.navigate("/")}
            />
          ) : (
            <Text style={[styles.noMatch, { color: colors.onSurfaceVariant }]}>
              No titles here match. Try another search or filter.
            </Text>
          )
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  // The buttons stay on the first line when a long name makes the bar taller.
  topBar: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 4 },
  menu: { height: 56, justifyContent: "center" },
  topBarButton: { width: 48, height: 56, alignItems: "center", justifyContent: "center" },
  heading: { flex: 1, minHeight: 56, justifyContent: "center", paddingHorizontal: 4, paddingVertical: 6 },
  title: { fontSize: 20, fontWeight: "700", letterSpacing: -0.2, lineHeight: 25 },
  facts: { fontSize: 13, lineHeight: 17 },
  controls: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  search: {
    flex: 1,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 24,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 0 },
  panelButton: {
    width: 74,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 24,
    borderWidth: 1,
  },
  dot: { position: "absolute", top: 2, right: 8, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  content: { paddingHorizontal: 12, flexGrow: 1 },
  listHeader: { gap: 10 },
  summary: { paddingHorizontal: 8 },
  noMatch: { fontSize: 14, textAlign: "center", paddingVertical: 40, paddingHorizontal: 24 },
  dialogText: { fontSize: 14, lineHeight: 20 },
});
