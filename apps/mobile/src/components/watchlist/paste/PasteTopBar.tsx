import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";

export function PasteTopBar({ title, facts, children }: { title: string; facts?: string; children?: ReactNode }) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={[styles.bar, { paddingTop: top }]}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/lists"))}
        accessibilityRole="button"
        accessibilityLabel={t("common.back")}
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
        style={styles.back}
      >
        <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
      </Pressable>
      <View style={styles.heading}>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: colors.onSurface }]}>
          {title}
        </Text>
        {facts ? (
          <Text numberOfLines={1} style={[styles.facts, { color: colors.onSurfaceVariant }]}>
            {facts}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
  back: { width: 48, height: 56, alignItems: "center", justifyContent: "center" },
  heading: { flex: 1, paddingHorizontal: 4 },
  title: { fontSize: 20, fontWeight: "700", letterSpacing: -0.2, lineHeight: 25 },
  facts: { fontSize: 13, lineHeight: 17 },
});
