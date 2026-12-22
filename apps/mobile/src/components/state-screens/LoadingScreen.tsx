import { StyleSheet, Text, View } from "react-native";
import { Spinner } from "@/components/shared/ui/Spinner";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

export function LoadingScreen({ label }: { label?: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.container}>
      <Spinner />
      {label ? <Text style={[styles.label, { color: colors.onSurfaceVariant }]}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 32 },
  label: { fontSize: 14, fontStyle: "italic" },
});
