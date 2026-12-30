import { Pressable, StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";

/** Round filters button that sits beside the Movies/Shows switch, with an active-filter count badge. */
export function FilterButton({ count, onPress }: { count: number; onPress: () => void }) {
  const { colors } = useAppTheme();
  const active = count > 0;
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
      accessibilityRole="button"
      accessibilityLabel={active ? t("filters.active", { number: count }) : t("app.filters")}
      style={[styles.button, { backgroundColor: active ? colors.secondaryContainer : colors.surfaceContainerHigh }]}
    >
      <AppIcon name="tune" size={22} color={active ? colors.onSecondaryContainer : colors.onSurface} />
      {active ? (
        <View style={[styles.badge, { backgroundColor: colors.primary, borderColor: colors.surface }]}>
          <Text style={[styles.badgeText, { color: colors.onPrimary }]}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 10.5, fontWeight: "800" },
});
