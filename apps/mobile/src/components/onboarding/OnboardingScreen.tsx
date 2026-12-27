import { useEffect, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TraktSections } from "@/components/settings/TraktSections";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { PaneWidth } from "@/components/shared/ui/PaneWidth";
import { PosterWall } from "@/components/shared/ui/PosterWall";
import { GetKeyButton, TmdbKeyForm } from "@/components/tmdb/TmdbKeyForm";
import { useAlertsSwitch } from "@/data-access-layer/library/alerts/queries";
import { useLibrary } from "@/data-access-layer/library/provider";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { useWindowSize } from "@/hooks/use-window-size";
import { useCatalogueAccess } from "@/store/data-source-store";
import { FEATURE_STEPS, ONBOARDING_STEPS, useOnboarding, type OnboardingScreenName } from "@/store/onboarding-store";
import { useTrakt } from "@/store/trakt-store";
import { OnboardingArt } from "./OnboardingArt";

const BAR_HEIGHT = 56;

/** What Cinq does, and the three things worth setting up. Only the first start shows it. */
export function OnboardingScreen() {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const { width, height, isTwoPane, isShort } = useWindowSize();
  const { step, goTo, finish } = useOnboarding();
  const index = ONBOARDING_STEPS.indexOf(step);
  const isFeature = FEATURE_STEPS.some((feature) => feature === step);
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
  const hasArt = isTwoPane || (!isShort && (isFeature || step === "alerts"));
  return (
    // One tree for both shapes, so that opening or folding the phone keeps what was typed.
    <View style={[styles.screen, { flexDirection: isTwoPane ? "row" : "column", backgroundColor: colors.surface }]}>
      <View style={{ width: paneWidth }}>
        {hasArt ? (
          <PaneWidth width={paneWidth}>
            <PosterWall height={isTwoPane ? height : Math.round(height * 0.44)}>
              <OnboardingArt step={step} />
            </PosterWall>
          </PaneWidth>
        ) : null}
      </View>
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.flex, { paddingTop: hasArt && !isTwoPane ? 0 : top + BAR_HEIGHT }]}
      >
        <ScrollView
          // Every step starts at its own top.
          key={step}
          contentContainerStyle={[styles.content, isTwoPane && styles.centred, { paddingBottom: bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Step step={step} onNext={next} />
          <Dots index={index} />
        </ScrollView>
      </KeyboardAvoidingView>
      {/* Over the artwork, so that it is at the top on every step. */}
      <View style={[styles.top, { width: paneWidth, paddingTop: top }]}>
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
        ) : (
          <View style={styles.back} />
        )}
        {isFeature ? <ActionButton label="Skip" variant="text" onPress={() => goTo("tmdb")} /> : null}
      </View>
    </View>
  );
}

function Step({ step, onNext }: { step: OnboardingScreenName; onNext: () => void }) {
  if (step === "tmdb") return <Tmdb onNext={onNext} />;
  if (step === "trakt") return <Trakt onNext={onNext} />;
  if (step === "alerts") return <Alerts onNext={onNext} />;
  const { title, text } = FEATURES[step];
  return (
    <>
      <Heading title={title}>{text}</Heading>
      <View style={styles.actions}>
        <ActionButton label={step === "welcome" ? "Take a look" : "Next"} onPress={onNext} />
      </View>
    </>
  );
}

const FEATURES: Record<Exclude<OnboardingScreenName, "tmdb" | "trakt" | "alerts">, { title: string; text: string }> = {
  welcome: {
    title: "Always know what to watch next",
    text: "Your movies and shows in one place, in as many lists as you like.",
  },
  discover: {
    title: "See what's out, and where",
    text: "What's in theatres for the big screen, what's on digital for the couch, and what comes out next. All in one feed.",
  },
  progress: {
    title: "Pick up where you left off",
    text: "Tick an episode, and the next one is waiting. Every list shows what's ready to watch right now.",
  },
  calendar: {
    title: "Something to look forward to",
    text: "Save a title and it lands in your calendar. One glance shows the new seasons and movies coming your way, month by month.",
  },
  yours: {
    title: "Yours, with or without us",
    text: "No account and no subscription. Your lists are on your phone, work offline and can be saved to a file. Movie data comes from TMDB, with a free key you make in the next step.",
  },
  // Not shown yet, see `OnboardingScreenName`.
  sharing: {
    title: "Better with friends",
    text: "Share a list, add titles together, and see what your friends are watching.",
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
            <Text style={[styles.stepText, styles.flex, { color: colors.onSurface }]}>{text}</Text>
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
  top: {
    position: "absolute",
    top: 0,
    right: 0,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 8,
  },
  back: { width: 48, height: BAR_HEIGHT, alignItems: "center", justifyContent: "center" },
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 20,
  },
  centred: { justifyContent: "center" },
  heading: { gap: 8 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: "800", letterSpacing: -0.4 },
  body: { fontSize: 16, lineHeight: 23 },
  stepText: { fontSize: 14, lineHeight: 20 },
  keySteps: { gap: 10 },
  keyStep: { flexDirection: "row", gap: 12 },
  keyNumber: { width: 16, fontSize: 15, lineHeight: 20, fontWeight: "800" },
  actions: { gap: 8 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  currentDot: { width: 24 },
});
