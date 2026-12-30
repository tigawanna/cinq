import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { Rect } from "@/components/shared/transitions/poster-flight";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import type { WatchlistSummary } from "@/data-access-layer/library/lists";
import { useSavedIn } from "@/data-access-layer/library/saved-titles";
import {
  createWatchlistMutation,
  toggleInListMutation,
  useWatchlists,
} from "@/data-access-layer/library/watchlist-queries";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { formatAgoInline } from "@/lib/format-ago";
import { t } from "@/locales/text";
import type { MediaLike } from "@/types/unified-media";
import { ListNameDialog } from "../ListNameDialog";
import { countTitles } from "../list-view-options";
import { useQuickAdd } from "./quick-add-store";

const WIDTH = 252;
const MARGIN = 12;
const GAP = 6;
/** How many lists show before "All lists". */
const SHORT = 5;

/** The quick-add popover and its "New watchlist" dialog. Goes above the navigator. */
export function QuickAdd() {
  const { picking, naming, close } = useQuickAdd();
  const db = useLibraryDb();
  const create = useMutation(createWatchlistMutation(db));

  if (naming) {
    return (
      <ListNameDialog
        title={t("common.newWatchlist")}
        submitLabel={t("lists.createAndAdd")}
        onSubmit={(name) => create.mutateAsync({ name, media: naming })}
        onDismiss={close}
      />
    );
  }
  return picking ? <ListPicker media={picking.media} anchor={picking.anchor} onClose={close} /> : null;
}

function ListPicker({ media, anchor, onClose }: { media: MediaLike; anchor: Rect; onClose: () => void }) {
  const { colors } = useAppTheme();
  const frame = useSafeAreaFrame();
  const insets = useSafeAreaInsets();
  const db = useLibraryDb();
  const lists = useWatchlists();
  const savedIn = useSavedIn(media.media_type, media.id);
  const nameNewList = useQuickAdd((s) => s.nameNewList);
  const { mutate: toggle, error } = useMutation(toggleInListMutation(db));
  const [showAll, setShowAll] = useState(false);
  const ordered = useStableOrder(lists);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  // The button it points at has moved. Every tick is already saved, so nothing is lost.
  const { width, height } = useWindowDimensions();
  const [opened] = useState({ width, height });
  const isResized = width !== opened.width || height !== opened.height;
  useEffect(() => {
    if (isResized) onClose();
  }, [isResized, onClose]);

  const below = anchor.y + anchor.height / 2 < frame.height / 2;
  const top = anchor.y + anchor.height + GAP;
  const bottom = frame.height - anchor.y + GAP;
  const left = Math.max(insets.left + MARGIN, Math.min(anchor.x + anchor.width - WIDTH, frame.width - WIDTH - MARGIN));
  const place = below
    ? { top, maxHeight: frame.height - top - insets.bottom - MARGIN }
    : { bottom, maxHeight: frame.height - bottom - insets.top - MARGIN };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("common.close")} />
      <Animated.View
        entering={FadeIn.duration(140)}
        exiting={FadeOut.duration(100)}
        style={[
          styles.popover,
          { left, backgroundColor: colors.surfaceContainerHigh, borderColor: colors.outlineVariant },
          place,
        ]}
      >
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.onSurfaceVariant }]}>
          {t("lists.addToWatchlist")}
        </Text>
        <ScrollView style={styles.lists} showsVerticalScrollIndicator={false}>
          {(showAll ? ordered : ordered.slice(0, SHORT)).map((list) => (
            <ListOption
              key={list.id}
              list={list}
              checked={savedIn.includes(list.id)}
              onPress={() => toggle({ media, listId: list.id })}
            />
          ))}
          {!showAll && ordered.length > SHORT ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowAll(true)}
              android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
              style={styles.option}
            >
              <Text style={[styles.name, { color: colors.onSurfaceVariant }]}>{t("lists.allLists", { number: ordered.length })}</Text>
              <AppIcon name="expand_more" size={22} color={colors.onSurfaceVariant} />
            </Pressable>
          ) : null}
        </ScrollView>
        {error ? (
          <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.error }]}>
            {t("lists.couldntUpdate")}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => nameNewList(media)}
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
          style={[styles.create, { borderTopColor: colors.outlineVariant }]}
        >
          <AppIcon name="add" size={22} color={colors.primary} />
          <Text style={[styles.name, { color: colors.primary }]}>{t("common.newWatchlist")}</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** Ticking a list makes it the most recent one; it must not jump away under the finger. */
function useStableOrder(lists: WatchlistSummary[]): WatchlistSummary[] {
  const [order] = useState(() => lists.map((list) => list.id));
  return order.flatMap((id) => lists.find((list) => list.id === id) ?? []);
}

function ListOption({
  list,
  checked,
  onPress,
}: {
  list: WatchlistSummary;
  checked: boolean;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={list.name}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      style={styles.option}
    >
      <View style={styles.optionText}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.onSurface }]}>
          {list.name}
        </Text>
        <Text numberOfLines={1} style={[styles.detail, { color: colors.onSurfaceVariant }]}>
          {list.last_added_at ? `${t("lists.addedAgo", { ago: formatAgoInline(list.last_added_at) })} · ` : ""}
          {countTitles(list.count)}
        </Text>
      </View>
      <View
        style={[
          styles.check,
          checked
            ? { backgroundColor: colors.primary, borderColor: colors.primary }
            : { borderColor: colors.outline },
        ]}
      >
        {checked ? <AppIcon name="check" size={18} color={colors.onPrimary} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  popover: {
    position: "absolute",
    width: WIDTH,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    elevation: 8,
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  heading: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  lists: { flexShrink: 1 },
  option: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  optionText: { flex: 1 },
  name: { fontSize: 14, fontWeight: "600", lineHeight: 19 },
  detail: { fontSize: 12, lineHeight: 16 },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  error: { fontSize: 12.5, paddingHorizontal: 16, paddingVertical: 6 },
  create: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 16,
    marginTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
