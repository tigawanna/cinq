import type { ComponentProps } from "react";
import { Dialog } from "react-native-paper";
import { useWindowSize } from "@/hooks/use-window-size";

const MAX_WIDTH = 560;
const MARGIN = 26;

/** Paper's dialog, which would otherwise be as wide as the window. */
export function AppDialog({ style, ...props }: ComponentProps<typeof Dialog>) {
  const { width } = useWindowSize();
  return (
    <Dialog
      {...props}
      style={[{ width: Math.min(MAX_WIDTH, width - MARGIN * 2), marginHorizontal: 0, alignSelf: "center" }, style]}
    />
  );
}

/** Lifts a dialog with a text field above the middle, so the keyboard doesn't cover its buttons. */
export function useAboveKeyboard() {
  const { height } = useWindowSize();
  // A phone on its side has no room to lift it that far.
  return { marginBottom: Math.min(240, Math.max(0, (height - 420) * 0.6)) };
}
