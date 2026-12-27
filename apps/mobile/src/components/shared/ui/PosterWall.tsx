import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useWindowSize } from "@/hooks/use-window-size";

/** A poster and the gap after it. */
const COLUMN = 108;
const ROW = 156;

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
  const { width, isMedium } = useWindowSize();
  // An odd number, so that one is in the middle. The tilt lowers the left side: rows above fill that.
  const columns = Math.max(5, Math.ceil(width / COLUMN / 2) * 2 + 1);
  const rowsAbove = columns > 5 ? Math.ceil((width * 0.09) / ROW) : 0;
  const rows = Math.max(3, Math.ceil((height + 48) / ROW) + 1);
  const tones = [colors.surfaceContainerHigh, colors.surfaceContainer, colors.surfaceContainerHighest];
  return (
    <View
      style={[styles.container, { height }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <View style={[styles.wall, { top: -48 - rowsAbove * ROW }]}>
        {Array.from({ length: columns }, (_, column) => (
          <View key={column} style={[styles.column, { marginTop: column % 2 ? -64 : 0 }]}>
            {Array.from({ length: rows + rowsAbove }, (_, row) => (
              <View
                key={row}
                style={[styles.poster, { backgroundColor: tones[(column + row * 2) % tones.length] }]}
              />
            ))}
          </View>
        ))}
      </View>
      {/* Another size needs a new drawing: this one keeps its first. */}
      <Svg key={`${width}/${height}`} style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.surface} stopOpacity={fadeTop ? 1 : 0.2} />
            <Stop offset="0.35" stopColor={colors.surface} stopOpacity={fadeTop ? 0.35 : 0.48} />
            <Stop offset="1" stopColor={colors.surface} stopOpacity={1} />
          </LinearGradient>
          <LinearGradient id="sides" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.surface} stopOpacity={1} />
            <Stop offset="0.15" stopColor={colors.surface} stopOpacity={0} />
            <Stop offset="0.85" stopColor={colors.surface} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.surface} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fade)" />
        {/* A wide window can have room beside the wall, where it must not just end. */}
        {isMedium ? <Rect width="100%" height="100%" fill="url(#sides)" /> : null}
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: "hidden", alignItems: "center", justifyContent: "center" },
  wall: {
    position: "absolute",
    flexDirection: "row",
    gap: 12,
    transform: [{ rotate: "-10deg" }],
  },
  column: { gap: 12 },
  poster: { width: 96, height: 144, borderRadius: 14 },
});
