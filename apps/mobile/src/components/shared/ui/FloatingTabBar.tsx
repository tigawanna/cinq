import type { Tabs } from "expo-router";
import { useEffect, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { useWindowSize } from "@/hooks/use-window-size";
import { setTabBarAway, tabBarAway } from "./tab-bar-scroll";

/** expo-router does not re-export its tab bar props, so take them from `Tabs`. */
type BottomTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>["tabBar"]>
>[0];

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

const TAB_ICONS: Record<
  string,
  { icon: AppIconName; activeIcon?: AppIconName }
> = {
  index: { icon: "explore" },
  lists: { icon: "bookmark_border", activeIcon: "bookmark" },
  calendar: { icon: "calendar" },
  settings: { icon: "settings" },
};

/**
 * Space a scrolling tab screen must leave at the bottom so its last row can
 * scroll clear of the floating bar.
 */
export function useFloatingTabBarInset() {
  const { bottom } = useSafeAreaInsets();
  const { height, margin } = useBarSize();
  return height + margin * 2 + bottom;
}

/**
 * A rounded tab bar that floats above the content instead of docking to the edge. It makes room while you
 * scroll further, see `useTabBarScroll`.
 */
export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const { colors } = useAppTheme();
  const { bottom } = useSafeAreaInsets();

  const { height, margin, hasLabels } = useBarSize();

  // Its height, the space below it and its shadow.
  const wayOut = height + margin + bottom + 16;
  const away = useAnimatedStyle(() => ({ transform: [{ translateY: tabBarAway.get() * wayOut }] }));
  useEffect(() => setTabBarAway(false), [state.index]);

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
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label =
            typeof options.title === "string" ? options.title : route.name;
          const icons = TAB_ICONS[route.name] ?? { icon: "movie" as const };
          const tint = focused ? colors.onSurface : colors.onSurfaceVariant;

          const onPress = () => {
            const event = emitter.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={() =>
                emitter.emit({ type: "tabLongPress", target: route.key })
              }
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
            >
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
                      name={
                        focused && icons.activeIcon
                          ? icons.activeIcon
                          : icons.icon
                      }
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
