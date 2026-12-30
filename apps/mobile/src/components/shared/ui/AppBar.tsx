import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";
import type { AppBarProps } from "./AppBar.types";

export function AppBar({ title, onBack }: AppBarProps) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: top, backgroundColor: colors.surface }]}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={8} style={styles.back} accessibilityLabel={t("common.back")}>
          <AppIcon name="arrow_back" color={colors.onSurface} />
        </Pressable>
      ) : null}
      <Text numberOfLines={1} style={[styles.title, { color: colors.onSurface }]}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", minHeight: 56, paddingHorizontal: 4 },
  back: { padding: 12 },
  title: { flex: 1, fontSize: 20, fontWeight: "500", paddingHorizontal: 8 },
});
