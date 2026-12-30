import { useMemo, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { useRememberInsets, useTurnedInsets } from "@/store/window-insets-store";

/**
 * Keeps the sides free where a phone on its side has its camera or buttons. No screen has to think of that.
 *
 * After a turn Android lays out the old views first, and the app hears of it some frames later. So nothing in
 * here may wait for the app:
 * - Layout alone decides whether there is room for the sides. The page takes its width first, and only what is
 *   left goes to them, as much as the last turn needed.
 * - The status bar is lower on a phone on its side. The screens get the higher one both ways, or they would hop.
 */
export function SafeSides({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useSafeAreaFrame();
  const turned = useTurnedInsets();
  useRememberInsets();

  const { left, right, bottom } = insets;
  const top = Math.max(insets.top, turned?.top ?? 0);
  const steady = useMemo(() => ({ top, bottom, left, right }), [top, bottom, left, right]);
  // Never less than the window is wide when it is turned, or the sides would find room there.
  const page = Math.max(width - left - right, Math.min(width, height));

  return (
    <View style={styles.row}>
      <View style={[styles.side, { maxWidth: Math.max(left, turned?.left ?? 0) }]} />
      <View style={[styles.page, { flexBasis: page }]}>
        <SafeAreaInsetsContext value={steady}>{children}</SafeAreaInsetsContext>
      </View>
      <View style={[styles.side, { maxWidth: Math.max(right, turned?.right ?? 0) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row" },
  side: { flexBasis: 0, flexGrow: 1000, flexShrink: 0 },
  page: { flexGrow: 1, flexShrink: 1 },
});
