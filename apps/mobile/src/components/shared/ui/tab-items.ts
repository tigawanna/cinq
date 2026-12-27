import type { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import type { AppIconName } from "@/components/shared/icons/app-icons";

/** expo-router does not re-export its tab bar props, so take them from `Tabs`. */
export type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const TAB_ICONS: Record<string, { icon: AppIconName; activeIcon?: AppIconName }> = {
  index: { icon: "explore" },
  lists: { icon: "bookmark_border", activeIcon: "bookmark" },
  calendar: { icon: "calendar" },
  settings: { icon: "settings" },
};

/** The tabs, the same for the bar at the bottom and the one at the side. */
export function getTabItems({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  return state.routes.map((route, index) => {
    const { options } = descriptors[route.key];
    const focused = state.index === index;
    const label = typeof options.title === "string" ? options.title : route.name;
    const { icon, activeIcon = icon } = TAB_ICONS[route.name] ?? { icon: "movie" as const };
    return {
      key: route.key,
      label,
      icon: focused ? activeIcon : icon,
      focused,
      pressable: {
        onPress: () => {
          const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        },
        onLongPress: () => {
          emitter.emit({ type: "tabLongPress", target: route.key });
        },
        accessibilityRole: "tab" as const,
        accessibilityState: { selected: focused },
        accessibilityLabel: label,
      },
    };
  });
}
