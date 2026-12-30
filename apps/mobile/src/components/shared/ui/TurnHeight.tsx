import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";

/** How many points the probe loses for each point the window is wider. Steep, so that nothing stays in between. */
const SLOPE = 5;
/** More than rounding can make of a width. */
const MARGIN = 8;

/**
 * A view over the whole width that is lower on a phone on its side, by layout alone. A height from
 * `useWindowDimensions` comes some frames after the turn, and everything below it would hop.
 *
 * Only a width can be given in percent of the width, and a margin. So there is an empty view in here with a
 * negative margin, which is higher than needed in an upright window and gone in a wide one.
 */
export function TurnHeight({
  upright,
  side,
  style,
  children,
}: {
  upright: number;
  side: number;
  style?: StyleProp<ViewStyle>;
  /** Placed absolutely, or they would add to the height. */
  children?: ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  // Higher on its side is only the case on tablets, where the content changes too.
  if (upright <= side) return <View style={[styles.box, style, { height: width > height ? side : upright }]}>{children}</View>;
  const probe = (Math.min(width, height) + MARGIN) * SLOPE + upright;
  return (
    <View style={[styles.box, style, { minHeight: side, maxHeight: upright }]}>
      <View pointerEvents="none" style={[styles.probe, { height: probe }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: "hidden" },
  probe: { marginTop: `-${SLOPE * 100}%` },
});
