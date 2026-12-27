import type { ReactNode } from "react";
import { View } from "react-native";
import { PaneWidthContext } from "@/hooks/use-window-size";

/** One of two screens side by side. What is in it lays itself out for this width, not the window's. */
export function PaneWidth({ width, children }: { width: number; children: ReactNode }) {
  return (
    <PaneWidthContext value={width}>
      <View style={{ width, flexGrow: 1 }}>{children}</View>
    </PaneWidthContext>
  );
}
