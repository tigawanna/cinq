import type { Genre } from "@cinq/tmdb";
import { StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** Genre labels. Plain RN, so they can mount while the poster is still flying in. */
export function GenreChips({ genres }: { genres: Genre[] }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.row}>
      {genres.map((genre) => (
        <View key={genre.id} style={[styles.chip, { backgroundColor: colors.surfaceContainerHigh }]}>
          <Text style={[styles.label, { color: colors.onSurface }]}>{genre.name}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { height: 32, borderRadius: 8, paddingHorizontal: 14, justifyContent: "center" },
  label: { fontSize: 13, fontWeight: "500" },
});
