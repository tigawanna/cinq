import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { Glasses } from "@/components/shared/icons/Glasses";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { NAVIGATION_WIDTH } from "./navigation-place";
import { getTabItems, type TabLayoutProps } from "./tab-items";

/**
 * The tabs at the side, for a window that is wide but low: a tablet on its side, a Chromebook. It is always
 * there, because a drawer would hide four tabs behind a button while there is room for them.
 */
export function SideNavigation({
  state,
  navigation,
  hasNames,
}: Pick<TabLayoutProps, "state" | "navigation"> & { hasNames: boolean }) {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const items = getTabItems(state, (name) => navigation.navigate(name));
  const ripple = { color: withAlpha(colors.onSurface, 0.12), foreground: true };

  return (
    <View
      style={{
        flex: 1,
        width: NAVIGATION_WIDTH[hasNames ? "sidebar" : "strip"],
        paddingTop: top,
        backgroundColor: colors.surfaceContainerLow,
      }}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: bottom + 12 }]}
      >
        <View style={hasNames ? styles.wideBrand : styles.brand}>
          <Glasses width={40} color={colors.primary} />
          {hasNames ? <Text style={[styles.name, { color: colors.onSurface }]}>Cinq</Text> : null}
        </View>
        <View accessibilityRole="tablist" style={styles.tabs}>
          {items.map(({ key, label, icon, focused, pressable }) => {
            const iconColor = focused ? colors.onSecondaryContainer : colors.onSurfaceVariant;
            // Only there for the current tab: Android loses the round corners of a view that gets its colour later.
            const marker = focused ? (
              <View style={[StyleSheet.absoluteFill, styles.marker, { backgroundColor: colors.secondaryContainer }]} />
            ) : null;
            const weight = focused ? styles.current : styles.other;
            return hasNames ? (
              <Pressable key={key} {...pressable} android_ripple={ripple} style={styles.row}>
                {marker}
                <AppIcon name={icon} size={24} color={iconColor} />
                <Text numberOfLines={1} style={[styles.rowLabel, weight, { color: iconColor }]}>
                  {label}
                </Text>
              </Pressable>
            ) : (
              <Pressable key={key} {...pressable} android_ripple={ripple} style={styles.tab}>
                <View style={styles.indicator}>
                  {marker}
                  <AppIcon name={icon} size={24} color={iconColor} />
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.label, weight, { color: focused ? colors.onSurface : colors.onSurfaceVariant }]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: 16, gap: 20 },
  brand: { alignItems: "center" },
  wideBrand: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 28 },
  name: { fontSize: 22, fontWeight: "700" },
  tabs: { paddingHorizontal: 8, gap: 4 },
  tab: { height: 64, borderRadius: 16, overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 4 },
  indicator: {
    width: 56,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  marker: { borderRadius: 28 },
  label: { fontSize: 12, letterSpacing: 0.2 },
  row: {
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
  },
  rowLabel: { flex: 1, fontSize: 15 },
  current: { fontWeight: "700" },
  other: { fontWeight: "500" },
});
