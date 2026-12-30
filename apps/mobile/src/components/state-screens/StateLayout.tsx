import type { ReactNode } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { PosterWall } from "@/components/shared/ui/PosterWall";
import { TurnHeight } from "@/components/shared/ui/TurnHeight";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { contentWidth, SHORT } from "@/hooks/use-window-size";

export interface StateLayoutProps {
  icon: AppIconName;
  title: string;
  message?: string;
  hint?: string;
  /** Colour of the poster in front. `missing` draws an empty, dashed slot. */
  tone?: "primary" | "tertiary" | "error" | "missing";
  children?: ReactNode;
}

const WALL_HEIGHT = 224;

/** Shared frame for empty and error states: one poster standing out from a blank wall, copy, actions. */
export function StateLayout({ icon, title, message, hint, tone = "primary", children }: StateLayoutProps) {
  const { colors } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const hasRoom = (high: number) => (high < SHORT ? 0 : WALL_HEIGHT);
  const poster = {
    primary: { bg: colors.primary, fg: colors.onPrimary, border: colors.primary },
    tertiary: { bg: colors.tertiaryContainer, fg: colors.onTertiaryContainer, border: colors.tertiaryContainer },
    error: { bg: colors.errorContainer, fg: colors.onErrorContainer, border: colors.errorContainer },
    missing: { bg: colors.surface, fg: colors.primary, border: colors.primary },
  }[tone];

  return (
    <View style={styles.container}>
      {/* Without room for both, the words matter. */}
      <TurnHeight upright={hasRoom(Math.max(width, height))} side={hasRoom(Math.min(width, height))}>
        <View style={styles.wall}>
          <PosterWall height={WALL_HEIGHT} fadeTop>
            <Animated.View entering={ZoomIn.duration(280)}>
              <View
                style={[
                  styles.poster,
                  { backgroundColor: poster.bg, borderColor: poster.border },
                  tone === "missing" && styles.missing,
                ]}
              >
                <AppIcon name={icon} size={48} color={poster.fg} />
              </View>
            </Animated.View>
          </PosterWall>
        </View>
      </TurnHeight>
      <View style={[contentWidth.form, styles.content]}>
        <Text accessibilityRole="header" numberOfLines={3} style={[styles.title, { color: colors.onSurface }]}>
          {title}
        </Text>
        {message ? (
          <Text style={[styles.message, { color: colors.onSurfaceVariant }]}>{message}</Text>
        ) : null}
        {hint ? <Text style={[styles.hint, { color: colors.onSurfaceVariant }]}>{hint}</Text> : null}
        {children ? <View style={styles.actions}>{children}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  wall: { position: "absolute", top: 0, left: 0, right: 0 },
  poster: {
    width: 108,
    height: 162,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    // Same tilt as the wall behind it.
    transform: [{ rotate: "-10deg" }],
  },
  missing: { borderStyle: "dashed" },
  content: { paddingHorizontal: 24, paddingTop: 12, gap: 8 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: "800", letterSpacing: -0.4 },
  message: { fontSize: 16, lineHeight: 23 },
  hint: { fontSize: 13, lineHeight: 18 },
  actions: { marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 12 },
});
