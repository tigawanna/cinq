import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { ReleaseAlerts } from "@/components/alerts/ReleaseAlerts";
import { OnboardingGate } from "@/components/onboarding/OnboardingGate";
import { PosterFlights } from "@/components/shared/transitions/PosterFlights";
import { SafeSides } from "@/components/shared/ui/SafeSides";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { StartupScreen } from "@/components/state-screens/StartupScreen";
import { QuickAdd } from "@/components/watchlist/quick-add/QuickAdd";
import { forgetAccount } from "@/data-access-layer/library/account/account-session";
import { CatalogueRefresher, OldEpisodesMover } from "@/data-access-layer/library/progress/queries";
import { LibraryProvider, useSettings } from "@/data-access-layer/library/provider";
import { TraktSync } from "@/data-access-layer/library/trakt/queries";
import { useAppTheme, useApplyLook } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";

/** Where the app starts, also after signing in or out. Without it that is the sign-in form. */
export const unstable_settings = { anchor: "(tabs)" };

/**
 * On Android the detail screen is a layer that fades itself, because a normal
 * screen hides the list until it is gone, and the poster has to fly back over
 * it. iOS keeps a normal screen, which has the swipe back.
 */
const DETAIL_OPTIONS =
  Platform.OS === "android"
    ? ({
        presentation: "transparentModal",
        animation: "none",
        contentStyle: { backgroundColor: "transparent" },
      } as const)
    : ({ animation: "fade" } as const);

/** It opens on top of the detail screen, and only a modal can be above another one. */
const SEASON_OPTIONS = Platform.OS === "android" ? ({ presentation: "modal", animation: "fade" } as const) : undefined;

function OnMount({ run }: { run: () => void }) {
  useEffect(run, [run]);
  return null;
}

/** Below the library, where the settings are. */
function ApplyLook() {
  useApplyLook(useSettings());
  return null;
}

/**
 * The tab group (Discover / Lists / Calendar / Settings) sits under one Stack, so
 * a list, the title detail screen and auth open above the floating tab bar. The
 * library is open for every screen in here.
 */
export default function ContainerLayout() {
  const { colors } = useAppTheme();
  // Startup, in order: the library opens (or fails), the logo comes to rest,
  // the app mounts behind it, the startup screen leaves.
  const [opened, setOpened] = useState(false);
  const [atRest, setAtRest] = useState(false);
  const [mounted, setMounted] = useState(false);
  const onOpened = useCallback(() => setOpened(true), []);
  const onAtRest = useCallback(() => setAtRest(true), []);
  // Wait for the first screen to finish laying out, or it makes the exit stutter.
  const onMounted = useCallback(() => {
    requestIdleCallback(() => setMounted(true), { timeout: 1500 });
  }, []);
  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <LibraryProvider
        // The startup screen covers the first open; this is for a retry after an error.
        fallback={
          mounted ? (
            <SafeSides>
              <LoadingScreen />
            </SafeSides>
          ) : null
        }
        signedOut={
          <>
            <SafeSides>
              <EmptyScreen
                icon="person"
                title={t("errors.youWereSignedOut")}
                message={t("errors.signedOutHint")}
                actionLabel={t("common.continue")}
                onAction={() => void forgetAccount()}
              />
            </SafeSides>
            <OnMount run={onOpened} />
            {atRest ? <OnMount run={onMounted} /> : null}
          </>
        }
        errorFallback={({ error, retry }) => (
          <>
            <SafeSides>
              <EmptyScreen
                icon="close"
                title={t("errors.couldntOpenLibrary")}
                message={t("errors.couldntOpenLibraryHint")}
                hint={error.message}
                actionLabel={t("common.retry")}
                onAction={retry}
              />
            </SafeSides>
            <OnMount run={onOpened} />
            {atRest ? <OnMount run={onMounted} /> : null}
          </>
        )}
      >
        <ApplyLook />
        <OnMount run={onOpened} />
        {atRest ? (
          <>
            <OnboardingGate>
              <SafeSides>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="list/[id]" />
                  <Stack.Screen name="paste" />
                  <Stack.Screen name="show/[id]" />
                  <Stack.Screen name="trakt" />
                  <Stack.Screen name="season/[showId]/[season]" options={SEASON_OPTIONS} />
                  <Stack.Screen name="[type]/[id]" options={DETAIL_OPTIONS} />
                  <Stack.Screen name="(auth)" options={{ presentation: "modal" }} />
                </Stack>
              </SafeSides>
              {/* These use places in the window, so they have all of it. */}
              <PosterFlights />
              <QuickAdd />
              <ReleaseAlerts />
            </OnboardingGate>
            {/* These also run during the introduction, where an import from Trakt can start. */}
            <OldEpisodesMover />
            <CatalogueRefresher />
            <TraktSync />
            <OnMount run={onMounted} />
          </>
        ) : null}
      </LibraryProvider>
      <StartupScreen settle={opened} onSettled={onAtRest} done={mounted} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
