import Constants from "expo-constants";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { BouncyRow } from "@/components/shared/ui/BouncyRow";
import { useTabBarInset } from "@/components/shared/ui/TabBar";
import { useTabBarScroll } from "@/components/shared/ui/tab-bar-scroll";
import { SegmentedSwitch } from "@/components/shared/ui/SegmentedSwitch";
import { useSettings } from "@/data-access-layer/library/provider";
import { useChangeSettings } from "@/data-access-layer/library/settings/queries";
import type { AppearanceMode } from "@/data-access-layer/library/settings/settings-rows";
import { DEFAULT_SHARE_TEXT } from "@/components/tmdb/share/share-text";
import { ACCENTS, type AccentId } from "@/hooks/theme/brand";
import { isDynamicPalette, supportsSeedPalettes } from "@/hooks/theme/material-palette";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { t } from "@/locales/text";
import { AccountSection } from "./AccountSection";
import { BackupSection } from "./BackupSection";
import { DataSourceSection } from "./DataSourceSection";
import { ReleasesSection } from "./ReleasesSection";
import { Divider, Row, Section, settingsStyles } from "./settings-ui";

/** Google Play asks for it in the app as well as in the store. */
const PRIVACY_POLICY = "https://cinq.tigawanna.vip/privacy";

const APPEARANCE_OPTIONS = [
  { value: "system", label: t("settings.auto"), icon: "brightness_auto" },
  { value: "light", label: t("settings.light"), icon: "light_mode" },
  { value: "dark", label: t("settings.dark"), icon: "dark_mode" },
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
            accessibilityLabel={t("settings.accentLabel", { name: option.label })}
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

/**
 * The room for the status bar, which is lower on a phone on its side. The app hears of that some frames after a
 * turn, and then the whole list would hop. So it keeps the most it had.
 */
function useSteadyTop() {
  const { top } = useSafeAreaInsets();
  const [most, setMost] = useState(top);
  if (top > most) setMost(top);
  return Math.max(top, most);
}

/** Settings tab: account, movie data source, releases, watchlist backup, share text, light/dark, wallpaper colours and accent colour. */
export function SettingsScreen() {
  const { colors } = useAppTheme();
  const top = useSteadyTop();
  const bottomInset = useTabBarInset();
  const onScroll = useTabBarScroll(bottomInset);
  const router = useRouter();
  const { appearance, dynamicColor, shareText } = useSettings();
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
      <Text style={[styles.title, { color: colors.onSurface }]}>{t("common.settings")}</Text>

      <AccountSection />

      <DataSourceSection />

      <ReleasesSection />

      <BackupSection />

      <Section title={t("settings.sharing")}>
        <Pressable
          onPress={() => router.push("/share-text")}
          accessibilityRole="button"
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
        >
          <Row
            icon="share"
            title={t("settings.shareText")}
            subtitle={(shareText ?? DEFAULT_SHARE_TEXT) || t("settings.onlyThePicture")}
            trailing={<AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />}
          />
        </Pressable>
      </Section>

      <Section title={t("settings.appearance")}>
        <View style={settingsStyles.block}>
          <Text style={[settingsStyles.rowTitle, { color: colors.onSurface }]}>{t("settings.theme")}</Text>
          <SegmentedSwitch size="medium" options={APPEARANCE_OPTIONS} value={appearance} onChange={(next) => change({ appearance: next })} />
        </View>
      </Section>

      <Section title={t("settings.colours")}>
        <Row
          icon="wallpaper"
          title={t("settings.wallpaperColours")}
          subtitle={
            isDynamicPalette
              ? t("settings.wallpaperHint")
              : t("settings.needsAndroid12OrNewer")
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
                <Text style={[settingsStyles.rowTitle, { color: colors.onSurface }]}>{t("settings.accentColour")}</Text>
                <Text style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>
                  {isDynamicPalette && dynamicColor
                    ? t("settings.accentHintDynamic")
                    : t("settings.accentHint")}
                </Text>
              </View>
              <AccentSwatches />
            </View>
          </>
        ) : null}
      </Section>

      <Section title={t("settings.about")}>
        <Row icon="info" title="Cinq" subtitle={t("settings.version", { version })} />
        <Divider />
        <Pressable
          onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_POLICY)}
          accessibilityRole="link"
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
        >
          <Row
            icon="lock"
            title={t("settings.privacyPolicy")}
            subtitle={t("settings.privacyPolicyHint")}
            trailing={<AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />}
          />
        </Pressable>
        <Divider />
        <Row
          icon="movie"
          title={t("settings.movieAndShowData")}
          subtitle={t("settings.tmdbCredit")}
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
