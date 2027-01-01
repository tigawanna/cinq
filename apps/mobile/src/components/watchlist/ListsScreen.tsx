import { useMutation } from "@tanstack/react-query";
import { useIsFocused, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useTabBarInset } from "@/components/shared/ui/TabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { GridList } from "@/components/shared/ui/GridList";
import { PaneWidth } from "@/components/shared/ui/PaneWidth";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import type { ListCount } from "@/data-access-layer/library/progress/progress-rows";
import { useListCounts } from "@/data-access-layer/library/progress/queries";
import { DEFAULT_LIST_ID, type WatchlistSummary } from "@/data-access-layer/library/lists";
import { createWatchlistMutation, useWatchlists } from "@/data-access-layer/library/watchlist-queries";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth, useWindowSize } from "@/hooks/use-window-size";
import { formatAgoInline } from "@/lib/format-ago";
import { t } from "@/locales/text";
import { useLinesLeft } from "@/store/pasted-list-store";
import { listFacts } from "./list-view-options";
import { ListDetailScreen } from "./ListDetailScreen";
import { ListNameDialog } from "./ListNameDialog";
import { PosterStack } from "./PosterStack";

const GAP = 10;
const PADDING = 12;

const openList = (id: string) => ({ pathname: "/list/[id]", params: { id } }) as const;

/** The Lists tab: every watchlist on this phone. On an unfolded phone or a tablet, with an open list next to them. */
export function ListsScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const lists = useWatchlists();
  const isFocused = useIsFocused();
  const { width, isTwoPane } = useWindowSize();
  /** The list somebody opened in the second pane. Until then it shows the first one. */
  const [chosen, setChosen] = useState<string | null>(null);
  const open = lists.find((list) => list.id === chosen) ?? lists[0];
  const hasPane = isTwoPane && open !== undefined && !isUntouched(lists);
  const listWidth = hasPane ? width / 2 : width;

  // Folding the phone goes on with the list you were in.
  const hadPane = useRef(hasPane);
  useEffect(() => {
    if (hadPane.current && !isTwoPane && isFocused && chosen !== null && open?.id === chosen) router.push(openList(chosen));
    hadPane.current = hasPane;
  }, [hasPane, isTwoPane, isFocused, chosen, open?.id, router]);

  return (
    <View style={[styles.panes, { backgroundColor: colors.surface }]}>
      <PaneWidth width={listWidth}>
        <Lists
          openId={hasPane ? open.id : null}
          onOpen={(id) => (hasPane ? setChosen(id) : router.push(openList(id)))}
        />
      </PaneWidth>
      {hasPane ? (
        <PaneWidth width={listWidth}>
          <ListDetailScreen key={open.id} id={open.id} isPane />
        </PaneWidth>
      ) : null}
    </View>
  );
}

/** Only the default list, with nothing in it yet. */
const isUntouched = (lists: WatchlistSummary[]) =>
  lists.length === 1 && lists[0]?.id === DEFAULT_LIST_ID && lists[0].count === 0;

function Lists({ openId, onOpen }: { openId: string | null; onOpen: (id: string) => void }) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const bottomInset = useTabBarInset();
  const onScroll = useTabBarScroll(bottomInset);
  const db = useLibraryDb();
  const lists = useWatchlists();
  const counts = useListCounts();
  const { mutateAsync: create } = useMutation(createWatchlistMutation(db));
  const { isWide, fontScale } = useWindowSize();
  const columns = isWide ? 2 : 1;
  // The posters, or the text once that is larger.
  const cardHeight = 26 + Math.ceil(Math.max(78, 66 * fontScale));
  const [naming, setNaming] = useState(false);
  const untouched = isUntouched(lists);
  const linesLeft = useLinesLeft();
  const paste = () => router.push("/paste");

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={[contentWidth.page, styles.header, { paddingTop: top + 16 }]}>
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.onSurface }]}>
          {t("lists.yourLists")}
        </Text>
        <Pressable
          onPress={paste}
          accessibilityRole="button"
          accessibilityLabel={t("lists.pasteFromNotes")}
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
          style={[styles.paste, { backgroundColor: colors.surfaceContainerHigh }]}
        >
          <AppIcon name="content_paste" size={20} color={colors.onSurface} />
        </Pressable>
        <Pressable
          onPress={() => setNaming(true)}
          accessibilityRole="button"
          android_ripple={{ color: withAlpha(colors.onPrimary, 0.16) }}
          style={[styles.newList, { backgroundColor: colors.primary }]}
        >
          <AppIcon name="add" size={20} color={colors.onPrimary} />
          <Text style={[styles.newListLabel, { color: colors.onPrimary }]}>{t("lists.newList")}</Text>
        </Pressable>
      </View>

      {linesLeft > 0 ? (
        <View style={[contentWidth.page, styles.continueRow]}>
          <Pressable
            onPress={paste}
            accessibilityRole="button"
            android_ripple={{ color: withAlpha(colors.onSecondaryContainer, 0.12) }}
            style={[styles.continue, { backgroundColor: colors.secondaryContainer }]}
          >
            <AppIcon name="content_paste" size={20} color={colors.onSecondaryContainer} />
            <Text style={[styles.continueText, { color: colors.onSecondaryContainer }]}>
              {t("paste.continueList", { number: linesLeft })}
            </Text>
            <AppIcon name="chevron_right" size={24} color={colors.onSecondaryContainer} />
          </Pressable>
        </View>
      ) : null}

      {untouched ? (
        <EmptyScreen
          icon="bookmark"
          tone="primary"
          title={t("lists.yourWatchlistStartsHere")}
          message={t("lists.noListsHint")}
          actionLabel={t("common.findSomethingToWatch")}
          onAction={() => router.navigate("/")}
        >
          <ActionButton label={t("lists.pasteAList")} variant="outlined" onPress={paste} />
        </EmptyScreen>
      ) : (
        <GridList
          layout={{ columns, itemHeight: cardHeight, gap: GAP }}
          data={lists}
          onScroll={onScroll}
          keyExtractor={(list) => list.id}
          renderItem={(item) => (
            <ListCard
              list={item}
              height={cardHeight}
              progress={counts.get(item.id)}
              isOpen={item.id === openId}
              onOpen={() => onOpen(item.id)}
            />
          )}
          contentContainerStyle={[contentWidth.page, styles.content, { paddingBottom: bottomInset }]}
          showsVerticalScrollIndicator={false}
        />
      )}

      {naming ? (
        <ListNameDialog
          title={t("common.newWatchlist")}
          submitLabel={t("common.create")}
          onSubmit={(name) => create({ name })}
          onDismiss={() => setNaming(false)}
        />
      ) : null}
    </View>
  );
}

function readyText(count: ListCount | undefined): string {
  if (!count || count.ready + count.in_theatres === 0) return "";
  const parts = [];
  if (count.ready > 0) parts.push(t("lists.ready", { number: count.ready }));
  if (count.in_theatres > 0) parts.push(t("lists.inTheatres", { number: count.in_theatres }));
  // Alone it has room to say more.
  if (count.in_theatres === 0) return t("lists.readyCount", { number: count.ready });
  return parts.join(" · ");
}

function ListCard({
  list,
  height,
  progress,
  isOpen,
  onOpen,
}: {
  list: WatchlistSummary;
  height: number;
  progress: ListCount | undefined;
  /** Shown in the pane next to it. */
  isOpen: boolean;
  onOpen: () => void;
}) {
  const { colors } = useAppTheme();
  const nowText = readyText(progress);
  const facts = listFacts(list.count, progress);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityState={{ selected: isOpen }}
      accessibilityLabel={[list.name, facts, nowText].filter(Boolean).join(", ")}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      style={[styles.card, { height, backgroundColor: isOpen ? colors.secondaryContainer : colors.surfaceContainerLow }]}
    >
      <PosterStack posters={list.posters} />
      <View style={styles.cardText}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>
          {list.name}
        </Text>
        <Text numberOfLines={1} style={[styles.detail, { color: colors.onSurfaceVariant }]}>
          {facts}
          {list.last_added_at ? ` · ${t("lists.addedToAgo", { ago: formatAgoInline(list.last_added_at) })}` : ""}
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
  panes: { flex: 1, flexDirection: "row" },
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 20,
    paddingRight: 16,
    paddingBottom: 12,
  },
  heading: { flex: 1, fontSize: 28, fontWeight: "700", letterSpacing: -0.4 },
  paste: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  continueRow: { paddingHorizontal: PADDING, paddingBottom: 10 },
  continue: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    paddingLeft: 16,
    paddingRight: 12,
    paddingVertical: 8,
    overflow: "hidden",
  },
  continueText: { flex: 1, fontSize: 15, fontWeight: "600" },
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
  content: { paddingHorizontal: PADDING, paddingTop: 4 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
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
