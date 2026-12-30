import { useContext, useEffect } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { NavigationContext, SHORT, useWindowSize } from "@/hooks/use-window-size";
import { useBottomRoom } from "./BottomRoom";
import { setTabBarAway, tabBarAway } from "./tab-bar-scroll";
import { getTabItems, type TabBarProps } from "./tab-items";
import { TabIcon } from "./TabIcon";
import { TurnHeight } from "./TurnHeight";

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
 *
 * On a phone on its side it is lower, with the names beside the icons. Both shapes are in here, and layout alone
 * decides which one there is room for: the app only hears of a turn some frames later.
 */
export function TabBar({ state, navigateToTab }: TabBarProps) {
  const { colors } = useAppTheme();
  const room = useBottomRoom();
  const { width, height } = useWindowDimensions();
  const { isShort } = useWindowSize();
  const place = useContext(NavigationContext);
  const items = getTabItems(state, (name) => {
    const route = state.routes.find((tab) => tab.name === name);
    if (route) navigateToTab(route.key);
  });

  const away = useAnimatedStyle(() => ({ transform: [{ translateY: `${tabBarAway.get() * 100}%` }] }));
  // Also when it takes over from the tabs at the side.
  useEffect(() => setTabBarAway(false), [state.index, place]);

  const uprightIsLow = Math.max(width, height) < SHORT;
  const sideIsLow = Math.min(width, height) < SHORT;
  const upright = (uprightIsLow ? LOW_HEIGHT : HEIGHT) + room.upright;
  const side = (sideIsLow ? LOW_HEIGHT : HEIGHT) + room.side;

  return (
    <Animated.View style={[styles.bar, away]}>
      <TurnHeight upright={upright} side={side} style={{ backgroundColor: colors.surface }}>
        {/* The low one has the colour of the page: `SafeSides` keeps the sides free, and grey would end before the edges. */}
        <View style={[styles.line, { backgroundColor: colors.outlineVariant }]} />
        <TurnHeight
          upright={uprightIsLow ? 0 : upright}
          side={sideIsLow ? 0 : side}
          style={[styles.atTop, { backgroundColor: colors.surfaceContainer }]}
        />
        {/* Ends above the buttons of the system, or the shape that is not used would show behind them. */}
        <TurnHeight upright={uprightIsLow ? LOW_HEIGHT : HEIGHT} side={sideIsLow ? LOW_HEIGHT : HEIGHT} style={styles.atTop}>
          <View style={StyleSheet.absoluteFill}>
            <TurnHeight upright={uprightIsLow ? 0 : HEIGHT} side={sideIsLow ? 0 : HEIGHT}>
              <Tabs items={items} isLow={false} isHidden={isShort} />
            </TurnHeight>
            {/* Below the other one, so cut off unless that is gone. */}
            <View style={styles.low}>
              <Tabs items={items} isLow isHidden={!isShort} />
            </View>
          </View>
        </TurnHeight>
      </TurnHeight>
    </Animated.View>
  );
}

function Tabs({
  items,
  isLow,
  isHidden,
}: {
  items: ReturnType<typeof getTabItems>;
  isLow: boolean;
  /** Not the shape that shows, so a screen reader must not find it. */
  isHidden: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      accessibilityRole="tablist"
      importantForAccessibility={isHidden ? "no-hide-descendants" : "auto"}
      pointerEvents={isHidden ? "none" : "auto"}
      style={[styles.tabs, { height: isLow ? LOW_HEIGHT : HEIGHT }]}
    >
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
            return isLow ? (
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
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, bottom: 0 },
  // Not further apart than a thumb likes, on a tablet.
  tabs: { position: "absolute", top: 0, flexDirection: "row", width: "100%", maxWidth: 640, alignSelf: "center" },
  line: { position: "absolute", top: 0, left: 0, right: 0, height: StyleSheet.hairlineWidth },
  atTop: { position: "absolute", top: 0, left: 0, right: 0 },
  low: { height: LOW_HEIGHT },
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
