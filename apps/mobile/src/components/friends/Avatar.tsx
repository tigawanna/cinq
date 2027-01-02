import { StyleSheet, Text, View } from "react-native";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** The first letter of someone's name. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.secondaryContainer }]}>
      <Text
        importantForAccessibility="no"
        style={[styles.letter, { fontSize: size * 0.44, color: colors.onSecondaryContainer }]}
      >
        {[...name.trim()][0]?.toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: "center", justifyContent: "center" },
  letter: { fontWeight: "700" },
});
