import { StyleSheet, View } from "react-native";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** How much of what is out was watched. Next to text that says the same, so it is silent. */
export function ProgressBar({ value, total }: { value: number; total: number }) {
  const { colors } = useAppTheme();
  const part = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.track, { backgroundColor: colors.surfaceContainerHighest }]}
    >
      <View style={[styles.fill, { width: `${part * 100}%`, backgroundColor: colors.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 4, borderRadius: 2, overflow: "hidden" },
  fill: { height: 4, borderRadius: 2 },
});
