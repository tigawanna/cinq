import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/**
 * Decorative artwork for screens with nothing to list: a tilted wall of blank
 * posters fading into the page, with `children` centred in front.
 */
export function PosterWall({
  height,
  fadeTop = false,
  children,
}: {
  height: number;
  /** Also fade the top edge, for walls that start below a header. */
  fadeTop?: boolean;
  children?: ReactNode;
}) {
  const { colors } = useAppTheme();
  const tones = [colors.surfaceContainerHigh, colors.surfaceContainer, colors.surfaceContainerHighest];
  return (
    <View
      style={[styles.container, { height }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View style={styles.wall}>
        {[0, 1, 2, 3, 4].map((column) => (
          <View key={column} style={[styles.column, { marginTop: column % 2 ? -64 : 0 }]}>
            {[0, 1, 2].map((row) => (
              <View
                key={row}
                style={[styles.poster, { backgroundColor: tones[(column + row * 2) % tones.length] }]}
              />
            ))}
          </View>
        ))}
      </View>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.surface} stopOpacity={fadeTop ? 1 : 0.2} />
            <Stop offset="0.35" stopColor={colors.surface} stopOpacity={fadeTop ? 0.35 : 0.48} />
            <Stop offset="1" stopColor={colors.surface} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fade)" />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
  wall: {
    position: "absolute",
    top: -48,
    flexDirection: "row",
    gap: 12,
    transform: [{ rotate: "-10deg" }],
  },
  column: { gap: 12 },
  poster: { width: 96, height: 144, borderRadius: 14 },
});
