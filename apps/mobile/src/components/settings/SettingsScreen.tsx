import Constants from "expo-constants";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { SegmentedSwitch } from "@/components/shared/ui/SegmentedSwitch";
import { signOutUser } from "@/data-access-layer/auth/auth-api";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { ACCENTS, type AccentId } from "@/hooks/theme/brand";
import { isDynamicPalette, supportsSeedPalettes } from "@/hooks/theme/material-palette";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useThemeSettings, type AppearanceMode } from "@/store/theme-settings-store";

const APPEARANCE_OPTIONS = [
  { value: "system", label: "Auto", icon: "brightness_auto" },
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
] as const satisfies readonly { value: AppearanceMode; label: string; icon: AppIconName }[];

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.onSurfaceVariant }]}>{title}</Text>
      <View style={[styles.card, { backgroundColor: colors.surfaceContainerLow }]}>{children}</View>
    </View>
  );
}

function Row({
  icon,
  title,
  subtitle,
  trailing,
  disabled,
}: {
  icon: AppIconName;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.row, disabled && styles.disabled]}>
      <View style={[styles.rowIcon, { backgroundColor: colors.secondaryContainer }]}>
        <AppIcon name={icon} size={20} color={colors.onSecondaryContainer} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.onSurface }]}>{title}</Text>
        {subtitle ? <Text style={[styles.rowSubtitle, { color: colors.onSurfaceVariant }]}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </View>
  );
}

function Divider() {
  const { colors } = useAppTheme();
  return <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />;
}

function AccountCard() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { user, available } = useAuthUser();
  const name = user?.displayName || user?.email || null;
  const initial = (name ?? "?").trim().charAt(0).toUpperCase();

  return (
    <View style={[styles.card, styles.account, { backgroundColor: colors.surfaceContainerLow }]}>
      <View style={[styles.avatar, { backgroundColor: user ? colors.primary : colors.surfaceContainerHighest }]}>
        {user ? (
          <Text style={[styles.avatarText, { color: colors.onPrimary }]}>{initial}</Text>
        ) : (
          <AppIcon name="person" size={26} color={colors.onSurfaceVariant} />
        )}
      </View>
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={[styles.accountName, { color: colors.onSurface }]}>
          {user ? (user.displayName ?? "Signed in") : "Not signed in"}
        </Text>
        <Text numberOfLines={1} style={[styles.rowSubtitle, { color: colors.onSurfaceVariant }]}>
          {user
            ? (user.email ?? "")
            : available
              ? "Sign in to save titles on every device"
              : "Sign in isn't available in this build"}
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
      ) : available ? (
        <Pressable
          onPress={() => router.push("/signin")}
          style={[styles.textButton, { backgroundColor: colors.primary, borderColor: colors.primary }]}
          accessibilityRole="button"
        >
          <Text style={[styles.textButtonLabel, { color: colors.onPrimary }]}>Sign in</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function AccentSwatches() {
  const { colors, isDynamic } = useAppTheme();
  const accent = useThemeSettings((s) => s.accent);
  const pickAccent = useThemeSettings((s) => s.pickAccent);

  return (
    <View style={styles.swatches}>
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
    </View>
  );
}

/** Settings tab: account, light/dark, wallpaper colours and accent colour. */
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
    >
      <Text style={[styles.title, { color: colors.onSurface }]}>Settings</Text>

      <AccountCard />

      <Section title="Appearance">
        <View style={styles.block}>
          <Text style={[styles.rowTitle, { color: colors.onSurface }]}>Theme</Text>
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
            <View style={styles.block}>
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, { color: colors.onSurface }]}>Accent colour</Text>
                <Text style={[styles.rowSubtitle, { color: colors.onSurfaceVariant }]}>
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
        <Row icon="movie" title="Movie and show data" subtitle="Provided by TMDB" />
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 20 },
  title: { fontSize: 32, fontWeight: "800", letterSpacing: -0.4, paddingHorizontal: 4 },
  section: { gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", paddingHorizontal: 8 },
  card: { borderRadius: 24, overflow: "hidden" },
  block: { padding: 16, gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: "600" },
  rowSubtitle: { fontSize: 13, lineHeight: 18 },
  disabled: { opacity: 0.55 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },
  account: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 22, fontWeight: "800" },
  accountName: { fontSize: 17, fontWeight: "700" },
  textButton: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, justifyContent: "center" },
  textButtonLabel: { fontSize: 14, fontWeight: "700" },
  swatches: { flexDirection: "row", justifyContent: "space-between" },
  swatchItem: { alignItems: "center", gap: 6 },
  swatchRing: { padding: 3, borderRadius: 28, borderWidth: 2 },
  swatch: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  swatchMuted: { opacity: 0.45 },
  swatchLabel: { fontSize: 12 },
});
