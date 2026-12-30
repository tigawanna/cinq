import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Keeps the sides free where a phone on its side has its camera or buttons. No screen has to think of that.
 *
 * After a turn Android lays out the old views first, and the app hears of it some frames later. With a padding
 * the upright page was too narrow until then. So layout alone decides whether there is room for the sides: the
 * page takes its width first, and only what is left goes to them.
 */
export function SafeSides({ children }: { children: ReactNode }) {
  const { left, right } = useSafeAreaInsets();
  const { width, height } = useSafeAreaFrame();
  // Never less than the window is wide when it is turned, or the sides would find room there.
  const page = Math.max(width - left - right, Math.min(width, height));
  return (
    <View style={styles.row}>
      <View style={[styles.side, { maxWidth: left }]} />
      <View style={[styles.page, { flexBasis: page }]}>{children}</View>
      <View style={[styles.side, { maxWidth: right }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row" },
  side: { flexBasis: 0, flexGrow: 1000, flexShrink: 0 },
  page: { flexGrow: 1, flexShrink: 1 },
});
