import { ScrollView } from "react-native";
import type { BouncyRowProps } from "./bouncy-row-props";

/** A row that scrolls sideways and gives a little at both ends. iOS does that by itself. */
export function BouncyRow({ children, style, contentContainerStyle }: BouncyRowProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={style}
      contentContainerStyle={contentContainerStyle}
    >
      {children}
    </ScrollView>
  );
}
