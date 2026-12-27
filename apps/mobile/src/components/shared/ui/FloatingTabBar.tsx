import { useContext, useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { NavigationContext, useWindowSize } from "@/hooks/use-window-size";
import { setTabBarAway, tabBarAway } from "./tab-bar-scroll";
import { getTabItems, type TabBarProps } from "./tab-items";

const BAR_HEIGHT = 72;
const BAR_MARGIN = 12;
/** Only icons, for a phone on its side: it has too little height for the full bar. */
const LOW_BAR_HEIGHT = 48;
const LOW_BAR_MARGIN = 6;

function useBarSize() {
  const { isShort } = useWindowSize();
  return isShort
    ? { height: LOW_BAR_HEIGHT, margin: LOW_BAR_MARGIN, hasLabels: false }
    : { height: BAR_HEIGHT, margin: BAR_MARGIN, hasLabels: true };
}

/**
 * Space a scrolling tab screen must leave at the bottom so its last row can
 * scroll clear of the floating bar. With the tabs at the side that is only a margin.
 */
export function useFloatingTabBarInset() {
  const { bottom } = useSafeAreaInsets();
  const { height, margin } = useBarSize();
  const place = useContext(NavigationContext);
  return place === "bottom" ? height + margin * 2 + bottom : bottom + BAR_MARGIN;
}

/**
 * A rounded tab bar that floats above the content instead of docking to the edge. It makes room while you
 * scroll further, see `useTabBarScroll`.
 */
export function FloatingTabBar(props: TabBarProps) {
  const { state, descriptors, navigateToTab } = props;
  const items = getTabItems(state, (name) => {
    const route = state.routes.find((tab) => tab.name === name);
    if (route) navigateToTab(route.key);
  });
  const { colors } = useAppTheme();
  const { bottom } = useSafeAreaInsets();

  const { height, margin, hasLabels } = useBarSize();

  // Its height, the space below it and its shadow.
  const wayOut = height + margin + bottom + 16;
  const away = useAnimatedStyle(() => ({ transform: [{ translateY: tabBarAway.get() * wayOut }] }));
  const place = useContext(NavigationContext);
  // Also when it takes over from the tabs at the side.
  useEffect(() => setTabBarAway(false), [state.index, place]);

  // Hide on screens that ask for it (none today, but keeps the option working).
  const focusedOptions = descriptors[state.routes[state.index].key].options;
  if (
    (focusedOptions.tabBarStyle as { display?: string } | undefined)
      ?.display === "none"
  )
    return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.wrapper, { paddingBottom: bottom + margin }, away]}
    >
      <View
        style={[
          styles.bar,
          {
            height,
            borderRadius: height / 2,
            backgroundColor: colors.surfaceContainer,
            borderColor: colors.outlineVariant,
            shadowColor: "#000",
          },
        ]}
      >
        {items.map(({ key, label, icon, focused, pressable }) => {
          const tint = focused ? colors.onSurface : colors.onSurfaceVariant;
          return (
            <Pressable key={key} {...pressable} style={styles.tab}>
              {({ pressed }) => (
                <>
                  <View
                    style={[
                      styles.indicator,
                      {
                        backgroundColor: focused
                          ? colors.secondaryContainer
                          : pressed
                            ? withAlpha(colors.onSurface, 0.1)
                            : "transparent",
                      },
                    ]}
                  >
                    <AppIcon
                      name={icon}
                      size={24}
                      color={focused ? colors.onSecondaryContainer : tint}
                    />
                  </View>
                  {hasLabels ? (
                    <Text
                      style={[
                        styles.label,
                        { color: tint, fontWeight: focused ? "700" : "500" },
                      ]}
                    >
                      {label}
                    </Text>
                  ) : null}
                </>
              )}
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
  },
  bar: {
    flexDirection: "row",
    width: "86%",
    maxWidth: 440,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    elevation: 6,
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 2 },
  indicator: {
    width: 64,
    height: 32,
    borderRadius: 16,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontSize: 12, letterSpacing: 0.2 },
});
