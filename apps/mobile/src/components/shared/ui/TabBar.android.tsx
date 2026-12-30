import { useContext, useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { NavigationContext, useWindowSize } from "@/hooks/use-window-size";
import { setTabBarAway, tabBarAway } from "./tab-bar-scroll";
import { getTabItems, type TabBarProps } from "./tab-items";
import { TabIcon } from "./TabIcon";

const HEIGHT = 64;
/** For a phone on its side, with the names beside the icons. */
const LOW_HEIGHT = 48;
/** Below the last row when the tabs are at the side. */
const MARGIN = 12;

/** The room a scrolling tab screen leaves at the bottom, so that its last row can scroll clear of the bar. */
export function useTabBarInset() {
  const { bottom } = useSafeAreaInsets();
  const { isShort } = useWindowSize();
  const place = useContext(NavigationContext);
  if (place !== "bottom") return bottom + MARGIN;
  return bottom + (isShort ? LOW_HEIGHT : HEIGHT) + MARGIN;
}

/**
 * The navigation bar of Android: over the whole width, against the bottom, and behind the system's own buttons.
 * It makes room while you scroll further, see `useTabBarScroll`. iOS has a floating one in TabBar.tsx.
 */
export function TabBar({ state, navigateToTab }: TabBarProps) {
  const { colors } = useAppTheme();
  const { bottom, left, right } = useSafeAreaInsets();
  const { isShort } = useWindowSize();
  const place = useContext(NavigationContext);
  const items = getTabItems(state, (name) => {
    const route = state.routes.find((tab) => tab.name === name);
    if (route) navigateToTab(route.key);
  });

  const height = isShort ? LOW_HEIGHT : HEIGHT;
  const wayOut = height + bottom;
  const away = useAnimatedStyle(() => ({ transform: [{ translateY: tabBarAway.get() * wayOut }] }));
  // Also when it takes over from the tabs at the side.
  useEffect(() => setTabBarAway(false), [state.index, place]);

  // `SafeSides` keeps the sides free on a phone on its side. A bar of another colour would end before the edges.
  const color =
    left + right > 0
      ? { backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant }
      : { backgroundColor: colors.surfaceContainer };

  return (
    <Animated.View style={[styles.bar, { paddingBottom: bottom }, color, away]}>
      <View accessibilityRole="tablist" style={[styles.tabs, { height }]}>
        {items.map(({ key, label, icons, focused, pressable }) => (
          <Pressable key={key} {...pressable} style={styles.tab}>
            {({ pressed }) => {
              const highlight = focused ? colors.secondaryContainer : withAlpha(colors.onSurface, 0.1);
              // Only there when it shows: Android loses the round corners of a view that gets its colour later.
              const marker =
                focused || pressed ? (
                  <View style={[StyleSheet.absoluteFill, styles.marker, { backgroundColor: highlight }]} />
                ) : null;
              const icon = (
                <TabIcon
                  icons={icons}
                  focused={focused}
                  color={focused ? colors.onSecondaryContainer : colors.onSurfaceVariant}
                />
              );
              const name = (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    focused ? styles.current : styles.other,
                    { color: focused ? colors.onSurface : colors.onSurfaceVariant },
                  ]}
                >
                  {label}
                </Text>
              );
              return isShort ? (
                <View style={styles.lowPill}>
                  {marker}
                  {icon}
                  {name}
                </View>
              ) : (
                <>
                  <View style={styles.pill}>
                    {marker}
                    {icon}
                  </View>
                  {name}
                </>
              );
            }}
          </Pressable>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, bottom: 0 },
  // Not further apart than a thumb likes, on a tablet.
  tabs: { flexDirection: "row", width: "100%", maxWidth: 640, alignSelf: "center" },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  pill: { width: 56, height: 32, alignItems: "center", justifyContent: "center" },
  lowPill: {
    height: 36,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  marker: { borderRadius: 18 },
  label: { fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  current: { fontWeight: "700" },
  other: { fontWeight: "500" },
});
