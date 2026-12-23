import { StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** One quiet line above a list of titles: how it is sorted and filtered. */
export function ViewSummary({ parts }: { parts: (string | undefined)[] }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.row}>
      <AppIcon name="sort" size={16} color={colors.onSurfaceVariant} />
      <Text numberOfLines={1} style={[styles.text, { color: colors.onSurfaceVariant }]}>
        {parts.filter(Boolean).join(" · ")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  text: { flexShrink: 1, fontSize: 13 },
});
