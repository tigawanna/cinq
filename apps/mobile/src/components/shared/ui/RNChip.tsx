import { Pressable, StyleSheet, Text } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** RN Material 3 filter chip: for iOS and web, and for screens that are not Compose. */
export function RNChip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: AppIconName;
}) {
  const { colors } = useAppTheme();
  const fg = selected ? colors.onSecondaryContainer : colors.onSurfaceVariant;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.secondaryContainer : "transparent",
          borderColor: selected ? colors.secondaryContainer : colors.outlineVariant,
        },
      ]}
    >
      {icon ? <AppIcon name={icon} size={16} color={fg} /> : selected ? <AppIcon name="check" size={16} color={fg} /> : null}
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  label: { fontSize: 14, fontWeight: "500" },
});
