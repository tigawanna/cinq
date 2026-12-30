import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { PaneWidthContext } from "@/hooks/use-window-size";

/**
 * One of two screens side by side, or the only one. What is in it lays itself out for this width, not the window's.
 * Its own width is an equal share of the room: one in points would be the old one for some frames after a turn.
 */
export function PaneWidth({ width, children }: { width: number; children: ReactNode }) {
  return (
    <PaneWidthContext value={width}>
      <View style={styles.pane}>{children}</View>
    </PaneWidthContext>
  );
}

const styles = StyleSheet.create({ pane: { width: "100%", flexGrow: 1, flexShrink: 1 } });
