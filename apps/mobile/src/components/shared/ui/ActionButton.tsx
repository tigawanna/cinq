import { Pressable, StyleSheet, Text } from "react-native";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import type { ActionButtonProps } from "./ActionButton.types";

/** RN fallback (iOS/web) shaped like a Material 3 button. */
export function ActionButton({ label, onPress, variant = "filled", disabled }: ActionButtonProps) {
  const { colors } = useAppTheme();
  const palette = {
    filled: { bg: colors.primary, fg: colors.onPrimary, border: "transparent" },
    tonal: { bg: colors.secondaryContainer, fg: colors.onSecondaryContainer, border: "transparent" },
    outlined: { bg: "transparent", fg: colors.primary, border: colors.outline },
    text: { bg: "transparent", fg: colors.primary, border: "transparent" },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          opacity: disabled ? 0.38 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text style={[styles.label, { color: palette.fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 40,
    paddingHorizontal: 24,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontSize: 14, fontWeight: "600", letterSpacing: 0.1 },
});
