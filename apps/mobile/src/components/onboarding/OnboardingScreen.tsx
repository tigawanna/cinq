import { useEffect, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TraktSections } from "@/components/settings/TraktSections";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { Glasses } from "@/components/shared/icons/Glasses";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { PaneWidth } from "@/components/shared/ui/PaneWidth";
import { PosterWall } from "@/components/shared/ui/PosterWall";
import { GetKeyButton, TmdbKeyForm } from "@/components/tmdb/TmdbKeyForm";
import { useAlertsSwitch } from "@/data-access-layer/library/alerts/queries";
import { useLibrary } from "@/data-access-layer/library/provider";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { useWindowSize } from "@/hooks/use-window-size";
import { useCatalogueAccess } from "@/store/data-source-store";
import { ONBOARDING_STEPS, useOnboarding, type OnboardingStep } from "@/store/onboarding-store";
import { useTrakt } from "@/store/trakt-store";

const ART_HEIGHT = 240;

/** What Cinq is for, and the three things worth setting up. Only the first start shows it. */
export function OnboardingScreen() {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const { width, height, isTwoPane, isShort } = useWindowSize();
  const { step, goTo, finish } = useOnboarding();
  const index = ONBOARDING_STEPS.indexOf(step);
  const previous = ONBOARDING_STEPS[index - 1];
  const next = () => {
    const following = ONBOARDING_STEPS[index + 1];
    if (following) goTo(following);
    else finish();
  };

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
  const hasArt = isTwoPane || (!isShort && step === "welcome");
  return (
    // One tree for both shapes, so that opening or folding the phone keeps what was typed.
    <View style={[styles.screen, { flexDirection: isTwoPane ? "row" : "column", backgroundColor: colors.surface }]}>
      <View style={{ width: paneWidth }}>
        {hasArt ? (
          <PaneWidth width={paneWidth}>
            <PosterWall height={isTwoPane ? height : ART_HEIGHT + top}>
              <Glasses width={176} color={colors.primary} />
            </PosterWall>
          </PaneWidth>
        ) : null}
      </View>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <View style={[styles.top, { paddingTop: hasArt && !isTwoPane ? 0 : top }]}>
          {previous ? (
            <Pressable
              onPress={() => goTo(previous)}
              accessibilityRole="button"
              accessibilityLabel="Back"
              android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
              style={styles.back}
            >
              <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView
          // Every step starts at its own top.
          key={step}
          contentContainerStyle={[styles.content, { paddingBottom: bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Step step={step} onNext={next} />
          <Dots index={index} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Step({ step, onNext }: { step: OnboardingStep; onNext: () => void }) {
  if (step === "welcome") return <Welcome onNext={onNext} />;
  if (step === "tmdb") return <Tmdb onNext={onNext} />;
  if (step === "trakt") return <Trakt onNext={onNext} />;
  return <Alerts onNext={onNext} />;
}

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

const BENEFITS: { icon: AppIconName; title: string; text: string }[] = [
  { icon: "bookmark", title: "Save what you want to watch", text: "Movies and shows, in as many lists as you like." },
  { icon: "task_alt", title: "Pick up where you left off", text: "Tick an episode, and the next one is waiting." },
  { icon: "calendar", title: "See what's coming", text: "New seasons and movies, month by month." },
];

function Welcome({ onNext }: { onNext: () => void }) {
  const { colors } = useAppTheme();
  return (
    <>
      <Heading title="Always know what to watch next">Your movies and shows in one place, with no subscription.</Heading>
      <View style={styles.benefits}>
        {BENEFITS.map(({ icon, title, text }) => (
          <View key={title} style={styles.benefit}>
            <View style={[styles.benefitIcon, { backgroundColor: colors.secondaryContainer }]}>
              <AppIcon name={icon} size={22} color={colors.onSecondaryContainer} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.benefitTitle, { color: colors.onSurface }]}>{title}</Text>
              <Text style={[styles.benefitText, { color: colors.onSurfaceVariant }]}>{text}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <ActionButton label="Get started" onPress={onNext} />
      </View>
    </>
  );
}

const KEY_STEPS = [
  "Make a free account on themoviedb.org, or sign in.",
  "Open the API page in your account settings and ask for a key.",
  "Copy the key and paste it here.",
];

function Tmdb({ onNext }: { onNext: () => void }) {
  const { colors } = useAppTheme();
  const hasAccess = useCatalogueAccess() === "ready";
  if (hasAccess) {
    return (
      <>
        <Heading title="Movies and shows are ready">Your key works, so you can search and browse everything on TMDB.</Heading>
        <View style={styles.actions}>
          <ActionButton label="Continue" onPress={onNext} />
        </View>
      </>
    );
  }
  return (
    <>
      <Heading title="Get your free TMDB key">
        Posters, episodes and release dates come from TMDB, a free movie database. Cinq reads it with a key of your own.
      </Heading>
      <View style={styles.keySteps}>
        {KEY_STEPS.map((text, index) => (
          <View key={text} style={styles.keyStep}>
            <Text style={[styles.keyNumber, { color: colors.primary }]}>{index + 1}</Text>
            <Text style={[styles.benefitText, styles.flex, { color: colors.onSurface }]}>{text}</Text>
          </View>
        ))}
      </View>
      <GetKeyButton label="Open TMDB's API page" />
      <TmdbKeyForm submitLabel="Save key" />
      <View style={styles.actions}>
        <ActionButton label="Do this later" variant="text" onPress={onNext} />
      </View>
    </>
  );
}

function Trakt({ onNext }: { onNext: () => void }) {
  const isConnected = useTrakt((s) => s.isConnected);
  const hasTitles = useLibrary().items.length > 0;
  const hasUsedIt = isConnected || hasTitles;
  return (
    <>
      <Heading title="Already on Trakt?">
        Bring your lists and everything you watched. You can also do this later, in Settings.
      </Heading>
      <TraktSections />
      <View style={styles.actions}>
        <ActionButton label={hasUsedIt ? "Continue" : "Skip"} variant={hasUsedIt ? "filled" : "text"} onPress={onNext} />
      </View>
    </>
  );
}

function Alerts({ onNext }: { onNext: () => void }) {
  const { isPending, setIsOn } = useAlertsSwitch();
  // The phone asks for permission after "Turn on". Either answer ends the introduction.
  const answer = (isOn: boolean) => setIsOn(isOn, { onSettled: onNext });
  return (
    <>
      <Heading title="Hear when it comes out">
        Get an alert for new episodes, and when a movie you saved reaches theatres or digital. You can turn it off for any
        title.
      </Heading>
      <View style={styles.actions}>
        <ActionButton label="Turn on alerts" disabled={isPending} onPress={() => answer(true)} />
        <ActionButton label="Not now" variant="text" disabled={isPending} onPress={() => answer(false)} />
      </View>
    </>
  );
}

function Dots({ index }: { index: number }) {
  const { colors } = useAppTheme();
  return (
    <View
      accessible
      accessibilityLabel={`Step ${index + 1} of ${ONBOARDING_STEPS.length}`}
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
  top: { minHeight: 8, paddingHorizontal: 8 },
  back: { width: 48, height: 56, alignItems: "center", justifyContent: "center" },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 20,
  },
  heading: { gap: 8 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.4 },
  body: { fontSize: 16, lineHeight: 23 },
  benefits: { gap: 16 },
  benefit: { flexDirection: "row", alignItems: "center", gap: 14 },
  benefitIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  benefitTitle: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  benefitText: { fontSize: 14, lineHeight: 20 },
  keySteps: { gap: 10 },
  keyStep: { flexDirection: "row", gap: 12 },
  keyNumber: { width: 16, fontSize: 15, lineHeight: 20, fontWeight: "800" },
  actions: { gap: 8 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  currentDot: { width: 24 },
});
