import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, SectionList, StyleSheet, Text, TextInput, View } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { GridList } from "@/components/shared/ui/GridList";
import { useTabBarInset } from "@/components/shared/ui/TabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Notices } from "@/components/progress/Notices";
import { episodeRange } from "@/components/progress/release-text";
import { useCatalogueRefresh } from "@/components/progress/use-catalogue-refresh";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { FilterButton } from "@/components/shared/ui/FilterButton";
import { OverflowMenu } from "@/components/shared/ui/OverflowMenu";
import { UndoBar, type Undoable } from "@/components/shared/ui/UndoBar";
import { ViewSummary } from "@/components/shared/ui/ViewSummary";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { MediaCard } from "@/components/tmdb/MediaCard";
import {
  setEpisodeWatchedMutation,
  setMovieWatchedMutation,
  useListCounts,
  useMovies,
  useShowProgress,
} from "@/data-access-layer/library/progress/queries";
import { useMe } from "@/data-access-layer/friends/queries";
import { useLibrary, useLibraryDb } from "@/data-access-layer/library/provider";
import type { WatchlistItem, WatchlistSummary } from "@/data-access-layer/library/lists";
import {
  deleteWatchlistMutation,
  renameWatchlistMutation,
  restoreToListMutation,
  toggleInListMutation,
  useWatchlistItems,
  useWatchlists,
} from "@/data-access-layer/library/watchlist-queries";
import { prefetchTitles } from "@/data-access-layer/tmdb/prefetch";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { useResponsiveListView } from "@/hooks/use-responsive-list-view";
import { useToday } from "@/hooks/use-today";
import { formatAgoInline } from "@/lib/format-ago";
import { useRegion } from "@/data-access-layer/library/settings/queries";
import { t } from "@/locales/text";
import type { MediaLike } from "@/types/unified-media";
import { listSections, splitWatched, type ListRow, type ListSection } from "./list-sections";
import { changedCount, countTitles, DEFAULT_LIST_VIEW, LIST_SORTS, listFacts, viewList } from "./list-view-options";
import { ListNameDialog } from "./ListNameDialog";
import { ListViewSheet } from "./ListViewSheet";
import { SharingDialog } from "./SharingDialog";
import { WatchRow } from "./WatchRow";

type Card = MediaLike & { key: string };

function toCard(item: WatchlistItem): Card {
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

const SHOWING = { all: t("lists.moviesShows"), movie: t("common.movies"), tv: t("common.shows") } as const;

function describeDelete(count: number, isSignedIn: boolean) {
  if (isSignedIn) return count > 0 ? t("lists.deleteEverywhere", { count }) : t("lists.deleteEmptyEverywhere");
  return count > 0 ? t("lists.deleteWithTitles", { count }) : t("lists.deleteEmptyList");
}

/** One watchlist: search it, filter and sort it, rename or delete it. */
export function ListDetailScreen({
  id,
  isPane = false,
}: {
  id: string;
  /** Next to the lists, in the Lists tab: nothing to go back to, and the tab bar floats over it. */
  isPane?: boolean;
}) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const db = useLibraryDb();
  const list = useWatchlists().find((other) => other.id === id);
  const progress = useListCounts().get(id);
  const layout = useResponsiveListView({ key: "list_titles", minItemWidth: 100, initial: "list" });
  const { mutateAsync: rename } = useMutation(renameWatchlistMutation(db));
  const remove = useMutation(deleteWatchlistMutation(db));
  const [dialog, setDialog] = useState<"rename" | "delete" | "share" | null>(null);
  const { me, available } = useMe();
  const isShared = useLibrary().sharing.has(id) && me !== null;

  const goBack = () => {
    if (isPane) return;
    if (router.canGoBack()) router.back();
    else router.replace("/lists");
  };
  const inGrid = layout.orientation === "grid";

  let body: React.ReactNode = null;
  if (layout.isLoadingOrientation) body = <LoadingScreen />;
  else if (list) body = <ListTitles list={list} layout={layout} isPane={isPane} />;
  else if (remove.isIdle) {
    body = (
      <EmptyScreen
        icon="bookmark_border"
        title={t("lists.thisListIsGone")}
        message={t("lists.deletedHint")}
        actionLabel={t("lists.yourLists")}
        onAction={() => router.navigate("/lists")}
      />
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={[styles.topBar, isPane && !inGrid && contentWidth.rows, { paddingTop: top }]}>
        {isPane ? null : (
          <Pressable
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
            style={styles.topBarButton}
          >
            <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
          </Pressable>
        )}
        <View style={[styles.heading, isPane && styles.paneHeading]}>
          {list ? (
            <>
              {/* Never cut off: this is the one place to read a long name in full. */}
              <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
                {list.name}
              </Text>
              <Text numberOfLines={1} style={[styles.facts, { color: colors.onSurfaceVariant }]}>
                {listFacts(list.count, progress)}
                {list.last_added_at ? ` · ${t("lists.addedToAgo", { ago: formatAgoInline(list.last_added_at) })}` : ""}
              </Text>
              {isShared ? (
                <Text numberOfLines={1} style={[styles.facts, { color: colors.primary }]}>
                  {t("sharing.shared")}
                </Text>
              ) : null}
            </>
          ) : null}
        </View>
        {list ? (
          <View style={styles.menu}>
            <OverflowMenu
              label={t("lists.listOptions")}
              items={[
                ...(available
                  ? [
                      {
                        label: t("sharing.share"),
                        icon: "group",
                        onPress: () => (me === null ? router.push("/signin") : setDialog("share")),
                      } as const,
                    ]
                  : []),
                {
                  label: t("lists.pasteTitles"),
                  icon: "content_paste",
                  onPress: () => router.push({ pathname: "/paste", params: { listId: id } }),
                },
                { label: t("lists.renameList"), icon: "edit", onPress: () => setDialog("rename") },
                {
                  label: inGrid ? t("lists.listView") : t("lists.gridView"),
                  icon: inGrid ? "view_list" : "view_module",
                  onPress: layout.toggleOrientation,
                },
                { label: t("lists.deleteList"), icon: "delete", destructive: true, onPress: () => setDialog("delete") },
              ]}
            />
          </View>
        ) : null}
      </View>

      {body}

      {list && dialog === "rename" ? (
        <ListNameDialog
          title={t("lists.renameList")}
          submitLabel={t("common.save")}
          initialName={list.name}
          onSubmit={(name) => rename({ id, name })}
          onDismiss={() => setDialog(null)}
        />
      ) : null}
      {list && me !== null && dialog === "share" ? <SharingDialog id={id} me={me} onDismiss={() => setDialog(null)} /> : null}
      {list && dialog === "delete" ? (
        <Portal>
          <AppDialog
            visible
            onDismiss={() => setDialog(null)}
            style={{ backgroundColor: colors.surfaceContainerHigh }}
          >
            <Dialog.Title>{t("lists.deleteQuestion", { list: list.name })}</Dialog.Title>
            <Dialog.Content>
              <Text style={[styles.dialogText, { color: colors.onSurfaceVariant }]}>
                {describeDelete(list.count, me !== null)}
                {isShared ? ` ${t("sharing.deleteHint")}` : ""}
              </Text>
              {remove.isError ? (
                <Text style={[styles.dialogText, { color: colors.error }]}>{t("lists.couldntDeleteItTryAgain")}</Text>
              ) : null}
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setDialog(null)}>{t("common.cancel")}</Button>
              <Button
                textColor={colors.error}
                disabled={remove.isPending}
                onPress={() => remove.mutate(id, { onSuccess: goBack })}
              >
                {t("common.delete")}
              </Button>
            </Dialog.Actions>
          </AppDialog>
        </Portal>
      ) : null}
    </View>
  );
}

function ListTitles({
  list,
  layout,
  isPane,
}: {
  list: WatchlistSummary;
  layout: ReturnType<typeof useResponsiveListView>;
  isPane: boolean;
}) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const tabBarInset = useTabBarInset();
  const onScroll = useTabBarScroll(tabBarInset);
  const bottom = isPane ? tabBarInset : insets.bottom;
  const router = useRouter();
  const db = useLibraryDb();
  const today = useToday();
  const region = useRegion();
  const items = useWatchlistItems(list.id);
  const shows = useShowProgress(list.id);
  const movies = useMovies(list.id);
  const { mutate: setEpisodeWatched } = useMutation(setEpisodeWatchedMutation(db));
  const { mutate: setMovieWatched } = useMutation(setMovieWatchedMutation(db));
  const { mutate: toggleInList } = useMutation(toggleInListMutation(db));
  const { mutate: restoreToList } = useMutation(restoreToListMutation(db));
  const { failed, refreshControl } = useCatalogueRefresh();
  const [search, setSearch] = useState("");
  const [view, setView] = useState(DEFAULT_LIST_VIEW);
  const [filtersOpen, setFiltersOpen] = useState(false);
  /** Null until somebody opens or closes what was watched. */
  const [doneOpen, setDoneOpen] = useState<boolean | null>(null);
  const [lastChange, setLastChange] = useState<Undoable | null>(null);
  const { orientation, posterSize } = layout;

  const sections = useMemo<ListSection[]>(() => {
    const showById = new Map(shows.map((show) => [show.id, show]));
    const movieById = new Map(movies.map((movie) => [movie.id, movie]));
    const rows = viewList(items, view, search).map((item): ListRow => {
      if (item.media_type === "tv") return { item, type: "tv", progress: showById.get(item.id) };
      return { item, type: "movie", progress: movieById.get(item.id) };
    });
    return view.sort === "next" ? listSections(rows) : splitWatched(rows);
  }, [items, shows, movies, view, search]);
  const cards = useMemo(() => sections.flatMap((section) => section.data.map(({ item }) => item)), [sections]);

  const isSearching = search.trim() !== "";
  const narrowed = view.show !== "all" || isSearching;
  const sortLabel = LIST_SORTS.find((sort) => sort.value === view.sort)?.label;
  // A search must not hide what it found, and a list that is all watched must not look empty.
  const showDone = isSearching || (doneOpen ?? sections.every((section) => section.isDone));

  const tick = (row: ListRow) => {
    const { title } = row.item;
    if (row.type === "tv") {
      if (!row.progress || row.progress.season === null || row.progress.episode === null) return;
      const { id: showId, season, episode } = row.progress;
      setEpisodeWatched({ showId, season, episode, watched: true });
      setLastChange({
        label: t("progress.isWatched", { title: `${title} ${episodeRange(season, episode)}` }),
        undo: () => setEpisodeWatched({ showId, season, episode, watched: false }),
      });
      return;
    }
    const { id } = row.item;
    const watched = !row.progress?.is_watched;
    setMovieWatched({ id, watched });
    setLastChange({
      label: watched ? t("progress.isWatched", { title }) : t("lists.notWatched", { title }),
      undo: () => setMovieWatched({ id, watched: !watched }),
    });
  };

  const removeRow = ({ item }: ListRow) => {
    toggleInList({ media: toCard(item), listId: list.id });
    setLastChange({ label: t("lists.removedFrom", { title: item.title, list: list.name }), undo: () => restoreToList(item) });
  };

  // A show opens on its episodes, a movie on its details.
  const openerOf = (item: WatchlistItem) => {
    if (item.media_type === "movie") return undefined;
    return () => router.push({ pathname: "/show/[id]", params: { id: String(item.id), title: item.title } });
  };

  const header =
    items.length > 0 ? (
      <View style={styles.summary}>
        <ViewSummary
          parts={narrowed ? [t("lists.matching", { number: cards.length, total: items.length })] : [sortLabel, SHOWING[view.show]]}
        />
      </View>
    ) : undefined;

  const empty =
    items.length === 0 ? (
      <EmptyScreen
        icon="bookmark"
        tone="primary"
        title={t("lists.nothingInThisListYet")}
        message={t("lists.emptyListHint")}
        actionLabel={t("common.findSomethingToWatch")}
        onAction={() => router.navigate("/")}
      >
        <ActionButton
          label={t("lists.pasteTitles")}
          variant="outlined"
          onPress={() => router.push({ pathname: "/paste", params: { listId: list.id } })}
        />
      </EmptyScreen>
    ) : (
      <EmptyScreen
        icon="search"
        title={t("lists.noMatchInThisList")}
        message={t("lists.noMatchHint")}
        actionLabel={t("lists.showAll")}
        onAction={() => {
          setSearch("");
          setView(DEFAULT_LIST_VIEW);
        }}
      />
    );

  return (
    <>
      {items.length > 0 ? (
        <View style={[styles.controls, orientation === "list" && contentWidth.rows]}>
          <View style={[styles.search, { backgroundColor: colors.surfaceContainerHigh }]}>
            <AppIcon name="search" size={22} color={colors.onSurfaceVariant} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t("lists.search", { name: countTitles(list.count) })}
              placeholderTextColor={colors.onSurfaceVariant}
              accessibilityLabel={t("lists.search", { name: list.name })}
              autoCapitalize="none"
              returnKeyType="search"
              style={[styles.searchInput, { color: colors.onSurface }]}
            />
            {search ? (
              <Pressable
                onPress={() => setSearch("")}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={t("common.clearSearch")}
              >
                <AppIcon name="close" size={20} color={colors.onSurfaceVariant} />
              </Pressable>
            ) : null}
          </View>
          <FilterButton count={changedCount(view)} onPress={() => setFiltersOpen(true)} />
        </View>
      ) : null}

      {orientation === "list" ? (
        <SectionList
          onScroll={onScroll}
          sections={sections.map((section) => ({
            ...section,
            count: section.data.length,
            data: section.isDone && !showDone ? [] : section.data,
          }))}
          keyExtractor={(row) => row.item.key}
          renderItem={({ item: row }) => (
            <WatchRow
              row={row}
              listName={list.name}
              today={today}
              region={region}
              onTick={() => tick(row)}
              onRemove={() => removeRow(row)}
              onOpen={openerOf(row.item)}
            />
          )}
          renderSectionHeader={({ section }) => (
            <SectionHeading
              title={section.title}
              count={section.count}
              isOpen={section.isDone ? showDone : undefined}
              onToggle={() => setDoneOpen(!showDone)}
            />
          )}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={[contentWidth.rows, styles.rows, { paddingBottom: bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={refreshControl}
          ListHeaderComponent={
            <>
              {header}
              {items.length > 0 ? <Notices failed={failed} /> : null}
            </>
          }
          ListEmptyComponent={empty}
        />
      ) : (
        <GridList
          layout={layout}
          data={cards}
          keyExtractor={(card) => card.key}
          renderItem={(item) => <MediaCard item={toCard(item)} posterSize={posterSize} onOpen={openerOf(item)} />}
          onRest={prefetchTitles}
          onScroll={onScroll}
          contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={refreshControl}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
        />
      )}
      {filtersOpen ? (
        <ListViewSheet
          items={items}
          view={view}
          onChange={(change) => setView((now) => ({ ...now, ...change }))}
          orientation={orientation}
          onOrientationChange={layout.setOrientation}
          onDismiss={() => setFiltersOpen(false)}
        />
      ) : null}
      <UndoBar last={lastChange} bottom={bottom} onDismiss={() => setLastChange(null)} />
    </>
  );
}

function SectionHeading({
  title,
  count,
  isOpen,
  onToggle,
}: {
  title: string;
  count: number;
  /** Undefined for a section that can't be closed. */
  isOpen: boolean | undefined;
  onToggle: () => void;
}) {
  const { colors } = useAppTheme();
  if (!title) return <View style={styles.untitled} />;
  if (isOpen === undefined) {
    return (
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.onSurface }]}>
          {title}
        </Text>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: isOpen }}
      style={styles.sectionHeader}
    >
      <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
        {title} ({count})
      </Text>
      <AppIcon name={isOpen ? "expand_less" : "expand_more"} size={24} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  // The buttons stay on the first line when a long name makes the bar taller.
  topBar: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: 4 },
  menu: { height: 56, justifyContent: "center" },
  topBarButton: { width: 48, height: 56, alignItems: "center", justifyContent: "center" },
  heading: { flex: 1, minHeight: 56, justifyContent: "center", paddingHorizontal: 4, paddingVertical: 6 },
  paneHeading: { paddingLeft: 16 },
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
  content: { paddingHorizontal: 12, flexGrow: 1 },
  rows: { flexGrow: 1 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
  },
  sectionTitle: { fontSize: 17, fontWeight: "700" },
  untitled: { height: 10 },
  summary: { paddingHorizontal: 20 },
  dialogText: { fontSize: 14, lineHeight: 20 },
});
