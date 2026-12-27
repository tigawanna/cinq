import { StyleSheet, View, type ViewStyle } from "react-native";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

export interface PlaceholderShape {
  /** A row gets as many as fit with this width. The same rule as the list, but without knowing the width. */
  minWidth: number;
  gap: number;
  /** A poster with text of this height below it, or a plain card of this height. */
  textHeight?: number;
  height?: number;
}

/** Enough for the first screen. What doesn't fit is cut off. */
const COUNT = 15;
const CARDS = Array.from({ length: COUNT }, (_, index) => index);

/** Cards without content, which find their place by layout alone. */
export function PlaceholderCards({ shape, style }: { shape: PlaceholderShape; style?: ViewStyle }) {
  const { colors } = useAppTheme();
  const { minWidth, gap, textHeight, height } = shape;
  const color = { backgroundColor: colors.surfaceContainer };
  return (
    <View style={[styles.cards, { gap }, style]}>
      {CARDS.map((card) =>
        textHeight === undefined ? (
          <View key={card} style={[styles.row, color, { flexBasis: minWidth, height }]} />
        ) : (
          <View key={card} style={[styles.card, { flexBasis: minWidth }]}>
            <View style={[styles.poster, color]} />
            <View style={{ height: textHeight }}>
              <View style={[styles.title, color]} />
            </View>
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cards: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 12, paddingTop: 8 },
  row: { flexGrow: 1, borderRadius: 20 },
  card: { flexGrow: 1 },
  poster: { width: "100%", aspectRatio: 2 / 3, borderRadius: 16 },
  title: { width: "70%", height: 14, borderRadius: 7, marginTop: 10 },
});
