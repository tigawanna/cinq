import { useEffect, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TraktSections } from "@/components/settings/TraktSections";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { PaneWidth } from "@/components/shared/ui/PaneWidth";
import { PosterWall } from "@/components/shared/ui/PosterWall";
import { GetKeyButton, TmdbKeyField, useTmdbKeyForm } from "@/components/tmdb/TmdbKeyForm";
import { useAlertsSwitch } from "@/data-access-layer/library/alerts/queries";
import { useLibrary } from "@/data-access-layer/library/provider";
import { useWatchlists } from "@/data-access-layer/library/watchlist-queries";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { useWindowSize } from "@/hooks/use-window-size";
import { hasCinqServer } from "@/lib/env/client-env";
import { t } from "@/locales/text";
import { useCatalogueAccess } from "@/store/data-source-store";
import { FEATURE_STEPS, ONBOARDING_STEPS, SETUP_STEPS, useOnboarding, type OnboardingScreenName } from "@/store/onboarding-store";
import { useTrakt } from "@/store/trakt-store";
import { FirstListFields, useFirstListForm } from "./FirstList";
import { OnboardingArt } from "./OnboardingArt";

const BAR_HEIGHT = 56;

/**
 * What Cinq does, starting with a list of your own, and the three things worth setting up. Only the first start shows it.
 *
 * Every step has the dots and one wide button in the same place at the bottom, so that you can go through
 * it without looking for the button. The other way out is at the top right.
 */
export function OnboardingScreen() {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const { width, height, isTwoPane, isShort } = useWindowSize();
  const { step, goTo, finish } = useOnboarding();
  const index = ONBOARDING_STEPS.indexOf(step);
  const isFeature = FEATURE_STEPS.some((feature) => feature === step);
  const previous = ONBOARDING_STEPS[index - 1];
  const alerts = useAlertsSwitch();
  const next = () => {
    const following = ONBOARDING_STEPS[index + 1];
    if (following) goTo(following);
    else finish();
  };

  const hasAccess = useCatalogueAccess() === "ready";
  // The phone asks for permission after "Turn on". Either answer ends the introduction.
  const answerAlerts = (isOn: boolean) => alerts.setIsOn(isOn, { onSettled: next });
  const hasList = useLibrary().lists.length > 0;
  const canWait = (step === "list" && !hasList) || (step === "tmdb" && !hasAccess);
  const wayOut = canWait
    ? { label: t("onboarding.doThisLater"), onPress: next }
    : isFeature
      ? { label: t("onboarding.skip"), onPress: () => goTo(SETUP_STEPS[0]!) }
      : step === "alerts"
        ? { label: t("common.notNow"), onPress: () => answerAlerts(false), disabled: alerts.isPending }
        : null;

  useEffect(() => {
    if (!previous) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      goTo(previous);
      return true;
    });
    return () => subscription.remove();
  }, [previous, goTo]);

  const paneWidth = isTwoPane ? width / 2 : width;
  // The forms need the room more than the artwork does.
  const hasArt = isTwoPane || (!isShort && step !== "list" && (isFeature || step === "alerts"));
  return (
    // One tree for both shapes, so that opening or folding the phone keeps what was typed.
    <View style={[styles.screen, { flexDirection: isTwoPane ? "row" : "column", backgroundColor: colors.surface }]}>
      <View style={{ width: paneWidth }}>
        {hasArt ? (
          <PaneWidth width={paneWidth}>
            <PosterWall height={isTwoPane ? height : Math.round(height * 0.52)}>
              <OnboardingArt step={step} />
            </PosterWall>
          </PaneWidth>
        ) : null}
      </View>
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.flex, { paddingTop: hasArt && !isTwoPane ? 0 : top + BAR_HEIGHT }]}
      >
        {step === "tmdb" ? (
          hasAccess ? (
            <Page key={step} step={step} action={<WideButton label={t("common.continue")} onPress={next} />}>
              <Heading title={t("onboarding.moviesAndShowsAreReady")}>
                {t("onboarding.keyWorksHint")}
              </Heading>
            </Page>
          ) : (
            <Tmdb key={step} />
          )
        ) : step === "list" ? (
          <FirstList key={step} onNext={next} />
        ) : step === "trakt" ? (
          <Trakt key={step} onNext={next} />
        ) : step === "alerts" ? (
          <Page
            key={step}
            step={step}
            action={<WideButton label={t("onboarding.turnOnAlerts")} disabled={alerts.isPending} onPress={() => answerAlerts(true)} />}
          >
            <Heading title={t("onboarding.hearWhenItComesOut")}>
              {t("onboarding.alertsHint")}
            </Heading>
          </Page>
        ) : (
          <Page
            key={step}
            step={step}
            action={<WideButton label={step === "welcome" ? t("onboarding.takeALook") : t("common.next")} onPress={next} />}
          >
            <Heading title={FEATURES[step].title}>{FEATURES[step].text}</Heading>
          </Page>
        )}
      </KeyboardAvoidingView>
      {/* Over the artwork, so that it is at the top on every step. */}
      <View style={[styles.top, { width: paneWidth, paddingTop: top }]}>
        {previous ? (
          <Pressable
            onPress={() => goTo(previous)}
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
            android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
            style={styles.back}
          >
            <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
          </Pressable>
        ) : (
          <View style={styles.back} />
        )}
        {wayOut ? <ActionButton variant="text" {...wayOut} /> : null}
      </View>
    </View>
  );
}

/** What a step says, and below it the dots and its button, which stay where they are. */
function Page({ step, action, children }: { step: OnboardingScreenName; action: ReactNode; children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  const { isTwoPane, isShort } = useWindowSize();
  return (
    <>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.column, styles.content, isTwoPane && styles.centred]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      <View style={[styles.column, styles.footer, isShort && styles.shortFooter, { paddingBottom: bottom + (isShort ? 8 : 24) }]}>
        <Dots step={step} />
        <View style={isShort && styles.flex}>{action}</View>
      </View>
    </>
  );
}

function WideButton({
  label,
  onPress,
  disabled,
  isQuiet = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  isQuiet?: boolean;
}) {
  return (
    <Button {...wide} mode={isQuiet ? "contained-tonal" : "contained"} disabled={disabled} onPress={onPress}>
      {label}
    </Button>
  );
}

const FEATURES: Record<Exclude<OnboardingScreenName, "list" | "tmdb" | "trakt" | "alerts">, { title: string; text: string }> = {
  welcome: {
    title: t("onboarding.welcomeTitle"),
    text: t("onboarding.welcomeText"),
  },
  discover: {
    title: t("onboarding.seeWhatsOutAndWhere"),
    text: t("onboarding.discoverText"),
  },
  progress: {
    title: t("onboarding.progressTitle"),
    text: t("onboarding.progressText"),
  },
  calendar: {
    title: t("onboarding.somethingToLookForwardTo"),
    text: t("onboarding.calendarText"),
  },
  yours: {
    title: t("onboarding.yoursWithOrWithoutUs"),
    text: hasCinqServer ? t("onboarding.privateTextServer") : t("onboarding.privateText"),
  },
  // Not shown yet, see `OnboardingScreenName`.
  sharing: {
    title: t("onboarding.betterWithFriends"),
    text: t("onboarding.sharingText"),
  },
};

function Heading({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
        {title}
      </Text>
      <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>{children}</Text>
    </View>
  );
}

/** Cinq is about lists, so the first thing to do is to make one. */
function FirstList({ onNext }: { onNext: () => void }) {
  const [first] = useWatchlists();
  const hasList = useLibrary().lists.length > 0;
  const { form, isError } = useFirstListForm(onNext);
  if (hasList && first && !form.state.isSubmitting) {
    return (
      <Page step="list" action={<WideButton label={t("common.continue")} onPress={onNext} />}>
        <Heading title={t("onboarding.listReadyTitle", { list: first.name })}>{t("onboarding.listReadyText")}</Heading>
      </Page>
    );
  }
  return (
    <Page
      step="list"
      action={
        <form.AppForm>
          <form.SubmitButton label={t("onboarding.createList")} {...wide} />
        </form.AppForm>
      }
    >
      <Heading title={t("onboarding.listTitle")}>{t("onboarding.listText")}</Heading>
      <FirstListFields form={form} isError={isError} />
    </Page>
  );
}

const KEY_STEPS = [
  t("onboarding.keyStepAccount"),
  t("onboarding.keyStepApi"),
  t("onboarding.keyStepPaste"),
];

function Tmdb() {
  const { colors } = useAppTheme();
  const { form, save } = useTmdbKeyForm();
  return (
    <Page
      step="tmdb"
      action={
        <form.AppForm>
          <form.SubmitButton label={t("onboarding.saveKey")} {...wide} />
        </form.AppForm>
      }
    >
      <Heading title={t("onboarding.getYourFreeTmdbKey")}>
        {t("onboarding.keyHint")}
      </Heading>
      <View style={styles.keySteps}>
        {KEY_STEPS.map((text, index) => (
          <View key={text} style={styles.keyStep}>
            <Text style={[styles.keyNumber, { color: colors.primary }]}>{index + 1}</Text>
            <Text style={[styles.stepText, styles.flex, { color: colors.onSurface }]}>{text}</Text>
          </View>
        ))}
      </View>
      <GetKeyButton label={t("onboarding.openTmdbsApiPage")} />
      <View style={styles.keyField}>
        <TmdbKeyField form={form} save={save} />
      </View>
    </Page>
  );
}

function Trakt({ onNext }: { onNext: () => void }) {
  const isConnected = useTrakt((s) => s.isConnected);
  const { items, watchedEpisodes, watchedMovies } = useLibrary();
  const hasUsedIt = isConnected || items.length + watchedEpisodes.size + watchedMovies.size > 0;
  return (
    <Page
      step="trakt"
      action={
        // Quiet until then: connecting is what this step is for.
        <WideButton label={hasUsedIt ? t("common.continue") : t("onboarding.continueWithoutTrakt")} isQuiet={!hasUsedIt} onPress={onNext} />
      }
    >
      <Heading title={t("onboarding.alreadyOnTrakt")}>
        {t("onboarding.traktHint")}
      </Heading>
      <TraktSections />
    </Page>
  );
}

function Dots({ step: current }: { step: OnboardingScreenName }) {
  const { colors } = useAppTheme();
  const index = ONBOARDING_STEPS.findIndex((step) => step === current);
  return (
    <View
      accessible
      accessibilityLabel={t("onboarding.step", { step: index + 1, total: ONBOARDING_STEPS.length })}
      style={styles.dots}
    >
      {ONBOARDING_STEPS.map((step, dot) => (
        <View
          key={step}
          style={[
            styles.dot,
            dot === index && styles.currentDot,
            { backgroundColor: dot === index ? colors.primary : colors.outlineVariant },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  top: {
    position: "absolute",
    top: 0,
    right: 0,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8,
  },
  back: { width: 48, height: BAR_HEIGHT, alignItems: "center", justifyContent: "center" },
  column: { width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 24 },
  content: { flexGrow: 1, paddingTop: 8, paddingBottom: 16, gap: 20 },
  centred: { justifyContent: "center" },
  heading: { gap: 8 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.4 },
  body: { fontSize: 16, lineHeight: 23 },
  stepText: { fontSize: 14, lineHeight: 20 },
  keySteps: { gap: 10 },
  keyStep: { flexDirection: "row", gap: 12 },
  keyNumber: { width: 16, fontSize: 15, lineHeight: 20, fontWeight: "800" },
  keyField: { gap: 12 },
  footer: { paddingTop: 12, gap: 20 },
  shortFooter: { flexDirection: "row", alignItems: "center", gap: 24 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  currentDot: { width: 24 },
});

/** A button as wide as the text. */
const wide = {
  style: { borderRadius: 28 },
  contentStyle: { height: 56 },
  labelStyle: { fontSize: 16, lineHeight: 22 },
};
