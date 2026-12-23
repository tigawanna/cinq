import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { RNChip } from "@/components/shared/ui/RNChip";
import { SegmentedSwitch } from "@/components/shared/ui/SegmentedSwitch";
import type { WatchlistItem } from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";
import { DEFAULT_LIST_VIEW, LIST_SORTS, type ListView } from "./list-view-options";

const LAYOUTS = [
  { value: "grid", label: "Grid", icon: "view_module" },
  { value: "list", label: "List", icon: "view_list" },
] as const;

/** What to show, in which order, as a grid or list. Opens in place, above the titles. */
export function ListViewPanel({
  items,
  view,
  onChange,
  orientation,
  onOrientationChange,
}: {
  items: WatchlistItem[];
  view: ListView;
  onChange: (view: ListView) => void;
  orientation: ListOrientation;
  onOrientationChange: (orientation: ListOrientation) => void;
}) {
  const { colors } = useAppTheme();
  const movies = items.filter((item) => item.media_type === "movie").length;
  const label = (text: string) => (
    <Text style={[styles.label, { color: colors.onSurfaceVariant }]}>{text}</Text>
  );

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      style={[styles.panel, { backgroundColor: colors.surfaceContainerLow, borderColor: colors.outlineVariant }]}
    >
      {label("Show")}
      <SegmentedSwitch
        size="medium"
        options={[
          { value: "all", label: `All ${items.length}` },
          { value: "movie", label: `Movies ${movies}` },
          { value: "tv", label: `Shows ${items.length - movies}` },
        ]}
        value={view.show}
        onChange={(show) => onChange({ ...view, show })}
      />
      {label("Sort by")}
      <View style={styles.chips}>
        {LIST_SORTS.map((sort) => (
          <RNChip
            key={sort.value}
            label={sort.label}
            selected={view.sort === sort.value}
            onPress={() => onChange({ ...view, sort: sort.value })}
          />
        ))}
      </View>
      <View style={styles.footer}>
        <SegmentedSwitch
          size="medium"
          options={LAYOUTS}
          value={orientation}
          onChange={onOrientationChange}
          style={styles.layouts}
        />
        <Pressable onPress={() => onChange(DEFAULT_LIST_VIEW)} accessibilityRole="button" style={styles.reset}>
          <Text style={[styles.resetLabel, { color: colors.primary }]}>Reset</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 20, borderWidth: 1, padding: 14, gap: 10 },
  label: { fontSize: 12, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  layouts: { width: 184 },
  reset: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  resetLabel: { fontSize: 14, fontWeight: "700" },
});
