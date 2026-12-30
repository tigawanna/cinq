import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { t } from "@/locales/text";
import { TraktSections } from "./TraktSections";

/** Trakt, opened from Settings. */
export function TraktScreen() {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={[styles.topBar, { paddingTop: top }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
          style={styles.back}
        >
          <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
          Trakt
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={[contentWidth.rows, styles.content, { paddingBottom: bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <TraktSections />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingBottom: 8 },
  back: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "700" },
  content: { paddingHorizontal: 16 },
});
