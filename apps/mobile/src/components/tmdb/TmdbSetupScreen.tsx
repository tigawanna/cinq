import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { Glasses } from "@/components/shared/icons/Glasses";
import { PosterWall } from "@/components/shared/ui/PosterWall";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { hasCinqServer } from "@/lib/env/client-env";
import { useDataSource } from "@/store/data-source-store";
import { GetKeyButton, TmdbKeyForm } from "./TmdbKeyForm";

function ServerOption() {
  const { colors } = useAppTheme();
  const setSource = useDataSource((s) => s.setSource);
  return (
    <Pressable
      onPress={() => setSource("server")}
      accessibilityRole="button"
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      style={[styles.server, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <AppIcon name="cloud" size={24} color={colors.onSurfaceVariant} />
      <View style={styles.serverText}>
        <Text style={[styles.serverTitle, { color: colors.onSurface }]}>Use the Cinq server instead</Text>
        <Text style={[styles.serverSubtitle, { color: colors.onSurfaceVariant }]}>
          No key needed. You can switch back in Settings.
        </Text>
      </View>
      <AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

/**
 * Shown instead of the catalogue until the phone has a way to reach TMDB. The
 * key goes in right here, and the screen that needed it takes over once saved.
 */
export function TmdbSetupScreen({
  rejected = false,
  embedded = false,
}: {
  /** TMDB turned down the saved key, as opposed to there being none. */
  rejected?: boolean;
  /** Sits below another header: no artwork, no status bar padding. */
  embedded?: boolean;
}) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const bottomInset = useFloatingTabBarInset();

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.flex, { backgroundColor: colors.surface }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: embedded ? 24 : top, paddingBottom: bottomInset }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {embedded ? null : (
          <PosterWall height={220}>
            <Glasses width={176} color={colors.primary} />
          </PosterWall>
        )}
        <View style={styles.content}>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
              {rejected ? "Your key stopped working" : "Bring your own key"}
            </Text>
            <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>
              {rejected
                ? "TMDB no longer accepts the key saved on this phone. Paste a new one to carry on."
                : "Movies and shows come straight from TMDB, using a free key of your own. It stays on this phone."}
            </Text>
          </View>
          <View style={styles.form}>
            <TmdbKeyForm submitLabel={rejected ? "Replace key" : "Start browsing"} />
            <GetKeyButton label="Get a free key from TMDB" />
          </View>
          {hasCinqServer ? <ServerOption /> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: 24, gap: 20 },
  copy: { gap: 8 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.4 },
  body: { fontSize: 16, lineHeight: 23 },
  form: { gap: 4 },
  server: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 20,
    overflow: "hidden",
  },
  serverText: { flex: 1, gap: 2 },
  serverTitle: { fontSize: 15, fontWeight: "600" },
  serverSubtitle: { fontSize: 13, lineHeight: 18 },
});
