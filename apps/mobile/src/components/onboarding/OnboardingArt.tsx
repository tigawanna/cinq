import { StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { Glasses } from "@/components/shared/icons/Glasses";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";
import type { OnboardingScreenName } from "@/store/onboarding-store";

/** A small picture of what a step is about, in front of the wall of posters. Never names a real title. */
export function OnboardingArt({ step }: { step: OnboardingScreenName }) {
  const { colors } = useAppTheme();
  switch (step) {
    case "discover":
      return (
        <View style={styles.posters}>
          <Poster icon="movie" label={t("release.inTheatresHeading")} />
          <Poster icon="tv" label={t("release.onDigitalHeading")} isRaised />
          <Poster icon="calendar" label={t("release.comingUp")} />
        </View>
      );
    case "progress":
      return (
        <View style={styles.rows}>
          <Line label="S1 E3" isDone />
          <Line label="S1 E4" isDone />
          <Line label={t("onboarding.s1E5IsNext")} />
        </View>
      );
    case "calendar":
      return (
        <View style={styles.rows}>
          <Line label={t("onboarding.thisMonth")} icon="tv" />
          <Line label={t("onboarding.nextMonth")} icon="movie" />
          <Line label={t("onboarding.later")} icon="notifications_active" />
        </View>
      );
    case "sharing":
      return (
        <View style={styles.posters}>
          <Poster icon="person" />
          <Poster icon="bookmark" isRaised />
          <Poster icon="person" />
        </View>
      );
    case "welcome":
      return <Glasses width={176} color={colors.primary} />;
    default:
      return <Poster icon={ICONS[step]} isRaised />;
  }
}

const ICONS = { list: "view_list", yours: "bookmark", tmdb: "key", trakt: "sync", alerts: "notifications_active" } as const;

function Poster({ icon, label, isRaised = false }: { icon: AppIconName; label?: string; isRaised?: boolean }) {
  const { colors } = useAppTheme();
  const [background, foreground] = isRaised
    ? [colors.primary, colors.onPrimary]
    : [colors.secondaryContainer, colors.onSecondaryContainer];
  return (
    <View style={[styles.poster, isRaised && styles.raised, { backgroundColor: background }]}>
      <AppIcon name={icon} size={32} color={foreground} />
      {label ? <Text style={[styles.posterLabel, { color: foreground }]}>{label}</Text> : null}
    </View>
  );
}

function Line({ label, icon = "check", isDone }: { label: string; icon?: AppIconName; isDone?: boolean }) {
  const { colors } = useAppTheme();
  const isFilled = isDone === true;
  return (
    <View style={[styles.line, { backgroundColor: colors.surfaceContainerHigh, borderColor: colors.outlineVariant }]}>
      <Text style={[styles.lineLabel, { color: colors.onSurface }]}>{label}</Text>
      <View
        style={[
          styles.mark,
          { borderColor: isFilled ? colors.primary : colors.outline },
          isFilled && { backgroundColor: colors.primary },
        ]}
      >
        <AppIcon name={icon} size={18} color={isFilled ? colors.onPrimary : colors.onSurfaceVariant} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  posters: { flexDirection: "row", alignItems: "center", gap: 10 },
  poster: { width: 92, height: 138, borderRadius: 16, alignItems: "center", justifyContent: "center", gap: 8, padding: 6 },
  raised: { width: 104, height: 156 },
  posterLabel: { fontSize: 13, fontWeight: "700", textAlign: "center" },
  rows: { width: 260, gap: 8 },
  line: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 9,
  },
  lineLabel: { fontSize: 15, fontWeight: "600" },
  mark: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
