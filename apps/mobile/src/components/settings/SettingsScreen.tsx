import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { BouncyRow } from "@/components/shared/ui/BouncyRow";
import { useFloatingTabBarInset } from "@/components/shared/ui/FloatingTabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { SegmentedSwitch } from "@/components/shared/ui/SegmentedSwitch";
import { useSettings } from "@/data-access-layer/library/provider";
import { useChangeSettings } from "@/data-access-layer/library/settings/queries";
import type { AppearanceMode } from "@/data-access-layer/library/settings/settings-rows";
import { ACCENTS, type AccentId } from "@/hooks/theme/brand";
import { isDynamicPalette, supportsSeedPalettes } from "@/hooks/theme/material-palette";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { AccountSection } from "./AccountSection";
import { BackupSection } from "./BackupSection";
import { DataSourceSection } from "./DataSourceSection";
import { ReleasesSection } from "./ReleasesSection";
import { Divider, Row, Section, settingsStyles } from "./settings-ui";

/** Google Play asks for it in the app as well as in the store. */
const PRIVACY_POLICY = "https://cinq.tigawanna.vip/privacy";

const APPEARANCE_OPTIONS = [
  { value: "system", label: "Auto", icon: "brightness_auto" },
  { value: "light", label: "Light", icon: "light_mode" },
  { value: "dark", label: "Dark", icon: "dark_mode" },
] as const satisfies readonly { value: AppearanceMode; label: string; icon: AppIconName }[];

function AccentSwatches() {
  const { colors, isDynamic } = useAppTheme();
  const { accent } = useSettings();
  const change = useChangeSettings();

  return (
    <BouncyRow style={styles.swatchRow} contentContainerStyle={styles.swatches}>
      {ACCENTS.map((option) => {
        // While wallpaper colours are on, no accent is in use: none shows as selected.
        const selected = !isDynamic && option.id === accent;
        return (
          <Pressable
            key={option.id}
            // Also turns wallpaper colours off, so that the choice is visible straight away.
            onPress={() => change({ accent: option.id as AccentId, dynamicColor: false })}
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
  const onScroll = useTabBarScroll(bottomInset);
  const { appearance, dynamicColor } = useSettings();
  const change = useChangeSettings();
  const version = Constants.expoConfig?.version ?? "dev";

  return (
    <ScrollView
      onScroll={onScroll}
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={[contentWidth.rows, styles.content, { paddingTop: top + 16, paddingBottom: bottomInset + 8 }]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[styles.title, { color: colors.onSurface }]}>Settings</Text>

      <AccountSection />

      <DataSourceSection />

      <ReleasesSection />

      <BackupSection />

      <Section title="Appearance">
        <View style={settingsStyles.block}>
          <Text style={[settingsStyles.rowTitle, { color: colors.onSurface }]}>Theme</Text>
          <SegmentedSwitch size="medium" options={APPEARANCE_OPTIONS} value={appearance} onChange={(next) => change({ appearance: next })} />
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
              onValueChange={(next) => change({ dynamicColor: next })}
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
        <Pressable
          onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_POLICY)}
          accessibilityRole="link"
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
        >
          <Row
            icon="lock"
            title="Privacy policy"
            subtitle="What stays on your phone, and what doesn't"
            trailing={<AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />}
          />
        </Pressable>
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
  // Over the padding of the card, so that the colours scroll to its edge.
  swatchRow: { marginHorizontal: -16 },
  swatches: { flexDirection: "row", gap: 16, paddingHorizontal: 16 },
  swatchItem: { alignItems: "center", gap: 6 },
  swatchRing: { padding: 3, borderRadius: 28, borderWidth: 2 },
  swatch: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  swatchMuted: { opacity: 0.45 },
  swatchLabel: { fontSize: 12 },
});
