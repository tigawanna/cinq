import { useEffect, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

export interface StateLayoutProps {
  icon: AppIconName;
  title: string;
  message?: string;
  hint?: string;
  /** Tone of the icon badge. */
  tone?: "primary" | "tertiary" | "error";
  children?: ReactNode;
}

/** Shared frame for loading/empty/error states: breathing icon badge + copy + actions. */
export function StateLayout({ icon, title, message, hint, tone = "primary", children }: StateLayoutProps) {
  const { colors } = useAppTheme();
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.value = withRepeat(
      withSequence(withTiming(1.06, { duration: 1800 }), withTiming(1, { duration: 1800 })),
      -1,
      false,
    );
  }, [scale]);

  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const badge = {
    primary: { bg: colors.primaryContainer, fg: colors.onPrimaryContainer },
    tertiary: { bg: colors.tertiaryContainer, fg: colors.onTertiaryContainer },
    error: { bg: colors.errorContainer, fg: colors.onErrorContainer },
  }[tone];

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.badge, { backgroundColor: badge.bg }, animatedStyle]}>
        <AppIcon name={icon} size={44} color={badge.fg} />
      </Animated.View>
      <Text style={[styles.title, { color: colors.onSurface }]}>{title}</Text>
      {message ? (
        <Text style={[styles.message, { color: colors.onSurfaceVariant }]}>{message}</Text>
      ) : null}
      {hint ? <Text style={[styles.hint, { color: colors.outline }]}>{hint}</Text> : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 48,
    gap: 12,
  },
  badge: {
    width: 96,
    height: 96,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  title: { fontSize: 22, fontWeight: "600", textAlign: "center" },
  message: { fontSize: 16, lineHeight: 22, textAlign: "center", maxWidth: 320 },
  hint: { fontSize: 13, textAlign: "center", fontStyle: "italic", maxWidth: 300 },
  actions: { marginTop: 16, flexDirection: "row", gap: 12 },
});
