import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";

export interface BouncyRowProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Give it the padding of the page around it, so that items scroll to the edge of the screen. */
  contentContainerStyle?: StyleProp<ViewStyle>;
}
