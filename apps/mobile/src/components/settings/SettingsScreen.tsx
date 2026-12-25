import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { BouncyRow } from "@/components/shared/ui/BouncyRow";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { SegmentedSwitch } from "@/components/shared/ui/SegmentedSwitch";
import { signOutUser } from "@/data-access-layer/auth/auth-api";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { ACCENTS, type AccentId } from "@/hooks/theme/brand";
import { isDynamicPalette, supportsSeedPalettes } from "@/hooks/theme/material-palette";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useThemeSettings, type AppearanceMode } from "@/store/theme-settings-store";
import { BackupSection } from "./BackupSection";
import { DataSourceSection } from "./DataSourceSection";
import { ReleasesSection } from "./ReleasesSection";
import { Divider, Row, Section, settingsStyles } from "./settings-ui";

const APPEARANCE_OPTIONS = [
  { value: "system", label: "Auto", icon: "brightness_auto" },
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
] as const satisfies readonly { value: AppearanceMode; label: string; icon: AppIconName }[];

function AccountCard() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { user, available } = useAuthUser();
  const name = user?.displayName || user?.email || null;
  const initial = (name ?? "?").trim().charAt(0).toUpperCase();
  if (!user && !available) return null;

  return (
    <View style={[settingsStyles.card, styles.account, { backgroundColor: colors.surfaceContainerLow }]}>
      <View style={[styles.avatar, { backgroundColor: user ? colors.primary : colors.surfaceContainerHighest }]}>
        {user ? (
          <Text style={[styles.avatarText, { color: colors.onPrimary }]}>{initial}</Text>
        ) : (
          <AppIcon name="person" size={26} color={colors.onSurfaceVariant} />
        )}
      </View>
      <View style={settingsStyles.rowText}>
        <Text numberOfLines={1} style={[styles.accountName, { color: colors.onSurface }]}>
          {user ? (user.displayName ?? "Signed in") : "Not signed in"}
        </Text>
        <Text numberOfLines={1} style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>
          {user
            ? (user.email ?? "")
            : "Raises your Cinq server limit"}
        </Text>
      </View>
      {user ? (
        <Pressable
          onPress={() => void signOutUser()}
          style={[styles.textButton, { borderColor: colors.outline }]}
          accessibilityRole="button"
        >
          <Text style={[styles.textButtonLabel, { color: colors.onSurface }]}>Sign out</Text>
        </Pressable>
      ) : (
        <Pressable
          onPress={() => router.push("/signin")}
          style={[styles.textButton, { backgroundColor: colors.primary, borderColor: colors.primary }]}
          accessibilityRole="button"
        >
          <Text style={[styles.textButtonLabel, { color: colors.onPrimary }]}>Sign in</Text>
        </Pressable>
      )}
    </View>
  );
}

function AccentSwatches() {
  const { colors, isDynamic } = useAppTheme();
  const accent = useThemeSettings((s) => s.accent);
  const pickAccent = useThemeSettings((s) => s.pickAccent);

  return (
    <BouncyRow style={styles.swatchRow} contentContainerStyle={styles.swatches}>
      {ACCENTS.map((option) => {
        // While wallpaper colours are on, no accent is in use: none shows as selected.
        const selected = !isDynamic && option.id === accent;
        return (
          <Pressable
            key={option.id}
            onPress={() => pickAccent(option.id as AccentId)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${option.label} colour`}
            style={styles.swatchItem}
          >
            <View
              style={[
                styles.swatchRing,
                { borderColor: selected ? colors.onSurface : "transparent" },
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: option.seed }, isDynamic && styles.swatchMuted]}>
                {selected ? <AppIcon name="check" size={22} color="#FFFFFF" /> : null}
              </View>
            </View>
            <Text
              style={[
                styles.swatchLabel,
                { color: selected ? colors.onSurface : colors.onSurfaceVariant, fontWeight: selected ? "700" : "500" },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </BouncyRow>
  );
}

/** Settings tab: account, movie data source, releases, watchlist backup, light/dark, wallpaper colours and accent colour. */
export function SettingsScreen() {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const bottomInset = useFloatingTabBarInset();
  const { appearance, setAppearance, dynamicColor, setDynamicColor } = useThemeSettings();
  const version = Constants.expoConfig?.version ?? "dev";

  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottomInset + 8 }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.title, { color: colors.onSurface }]}>Settings</Text>

      <AccountCard />

      <DataSourceSection />

      <ReleasesSection />

      <BackupSection />

      <Section title="Appearance">
        <View style={settingsStyles.block}>
          <Text style={[settingsStyles.rowTitle, { color: colors.onSurface }]}>Theme</Text>
          <SegmentedSwitch size="medium" options={APPEARANCE_OPTIONS} value={appearance} onChange={setAppearance} />
        </View>
      </Section>

      <Section title="Colours">
        <Row
          icon="wallpaper"
          title="Wallpaper colours"
          subtitle={
            isDynamicPalette
              ? "Match your phone's Material You colours"
              : "Needs Android 12 or newer"
          }
          disabled={!isDynamicPalette}
          trailing={
            <Switch
              value={isDynamicPalette && dynamicColor}
              onValueChange={setDynamicColor}
              disabled={!isDynamicPalette}
              trackColor={{ false: colors.surfaceContainerHighest, true: colors.primary }}
              thumbColor={isDynamicPalette && dynamicColor ? colors.onPrimary : colors.outline}
            />
          }
        />
        {supportsSeedPalettes ? (
          <>
            <Divider />
            <View style={settingsStyles.block}>
              <View style={settingsStyles.rowText}>
                <Text style={[settingsStyles.rowTitle, { color: colors.onSurface }]}>Accent colour</Text>
                <Text style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>
                  {isDynamicPalette && dynamicColor
                    ? "Pick one to turn wallpaper colours off"
                    : "Cinq is the default. Each has a light and dark version."}
                </Text>
              </View>
              <AccentSwatches />
            </View>
          </>
        ) : null}
      </Section>

      <Section title="About">
        <Row icon="info" title="Cinq" subtitle={`Version ${version}`} />
        <Divider />
        <Row
          icon="movie"
          title="Movie and show data"
          subtitle="This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB."
        />
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 20 },
  title: { fontSize: 32, fontWeight: "800", letterSpacing: -0.4, paddingHorizontal: 4 },
  account: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 22, fontWeight: "800" },
  accountName: { fontSize: 17, fontWeight: "700" },
  textButton: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, justifyContent: "center" },
  textButtonLabel: { fontSize: 14, fontWeight: "700" },
  // Over the padding of the card, so that the colours scroll to its edge.
  swatchRow: { marginHorizontal: -16 },
  swatches: { flexDirection: "row", gap: 16, paddingHorizontal: 16 },
  swatchItem: { alignItems: "center", gap: 6 },
  swatchRing: { padding: 3, borderRadius: 28, borderWidth: 2 },
  swatch: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  swatchMuted: { opacity: 0.45 },
  swatchLabel: { fontSize: 12 },
});
