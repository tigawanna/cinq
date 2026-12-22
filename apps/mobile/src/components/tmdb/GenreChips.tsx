import { StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import type { GenreChipsProps } from "./GenreChips.types";

export function GenreChips({ genres }: GenreChipsProps) {
  const { colors } = useAppTheme();
  if (genres.length === 0) return null;
  return (
    <View style={styles.row}>
      {genres.map((genre) => (
        <View key={genre.id} style={[styles.chip, { borderColor: colors.outlineVariant }]}>
          <Text style={{ color: colors.onSurfaceVariant, fontSize: 14 }}>{genre.name}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
});
