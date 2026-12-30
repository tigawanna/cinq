import type { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { t } from "@/locales/text";

type TabsProps = ComponentProps<typeof Tabs>;
/** expo-router does not re-export its tab bar props, so take them from `Tabs`. */
export type TabBarProps = Parameters<NonNullable<TabsProps["tabBar"]>>[0];
/** What the `layout` of `Tabs` gets. */
export type TabLayoutProps = Parameters<NonNullable<TabsProps["layout"]>>[0];

/** The name is that of the file in app/(container)/(tabs). */
export const TABS: { name: string; label: string; icon: AppIconName; activeIcon?: AppIconName }[] = [
  { name: "index", label: t("app.discover"), icon: "explore" },
  { name: "lists", label: t("app.lists"), icon: "bookmark_border", activeIcon: "bookmark" },
  { name: "calendar", label: t("app.calendar"), icon: "calendar" },
  { name: "settings", label: t("common.settings"), icon: "settings" },
];

/**
 * The tabs, the same for the bar at the bottom and the one at the side. Not from the navigator's state: at the
 * side that has only the tabs that were opened before.
 */
export function getTabItems(
  state: { index: number; routes: readonly { name: string }[] },
  open: (name: string) => void,
) {
  const current = state.routes[state.index]?.name;
  return TABS.map(({ name, label, icon, activeIcon = icon }) => {
    const focused = name === current;
    return {
      key: name,
      label,
      icon: focused ? activeIcon : icon,
      focused,
      pressable: {
        onPress: () => {
          if (!focused) open(name);
        },
        accessibilityRole: "tab" as const,
        accessibilityState: { selected: focused },
        accessibilityLabel: label,
      },
    };
  });
}
