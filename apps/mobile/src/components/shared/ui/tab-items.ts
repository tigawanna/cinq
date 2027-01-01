import type { MaterialDesignIconsIconName } from "@react-native-vector-icons/material-design-icons";
import type { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { t } from "@/locales/text";

type TabsProps = ComponentProps<typeof Tabs>;
/** expo-router does not re-export its tab bar props, so take them from `Tabs`. */
export type TabBarProps = Parameters<NonNullable<TabsProps["tabBar"]>>[0];
/** What the `layout` of `Tabs` gets. */
export type TabLayoutProps = Parameters<NonNullable<TabsProps["layout"]>>[0];

export interface TabIcons {
  /** "calendar" is drawn by `TabIcon` itself. */
  filled: MaterialDesignIconsIconName;
  outline: MaterialDesignIconsIconName;
}

/** The name is that of the file in app/(container)/(tabs). */
export const TABS: { name: string; label: string; icons: TabIcons }[] = [
  { name: "index", label: t("app.discover"), icons: { filled: "compass", outline: "compass-outline" } },
  { name: "lists", label: t("app.lists"), icons: { filled: "bookmark", outline: "bookmark-outline" } },
  { name: "tracked", label: t("app.tracked"), icons: { filled: "check-circle", outline: "check-circle-outline" } },
  { name: "calendar", label: t("app.calendar"), icons: { filled: "calendar", outline: "calendar-month-outline" } },
  { name: "settings", label: t("common.settings"), icons: { filled: "cog", outline: "cog-outline" } },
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
  return TABS.map(({ name, label, icons }) => {
    const focused = name === current;
    return {
      key: name,
      label,
      icons,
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
