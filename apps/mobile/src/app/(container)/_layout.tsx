import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { PosterFlights } from "@/components/shared/transitions/PosterFlights";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { StartupScreen } from "@/components/state-screens/StartupScreen";
import { QuickAdd } from "@/components/watchlist/quick-add/QuickAdd";
import { EventSourcedDbProvider } from "@/data-access-layer/event-sourced/provider";
import { SavedTitlesProvider } from "@/data-access-layer/event-sourced/saved-titles";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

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

function OnMount({ run }: { run: () => void }) {
  useEffect(run, [run]);
  return null;
}

/**
 * The tab group (Lists / Discover / Settings) sits under one Stack, so
 * a list, the title detail screen and auth open above the floating tab bar. The device
 * database is open for every screen in here.
 */
export default function ContainerLayout() {
  const { colors } = useAppTheme();
  // Startup, in order: the database opens (or fails), the logo comes to rest,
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
      <EventSourcedDbProvider
        // The startup screen covers the first open; this is for a retry after an error.
        fallback={mounted ? <LoadingScreen /> : null}
        errorFallback={({ error, retry }) => (
          <>
            <EmptyScreen
              icon="close"
              title="Couldn't open your library"
              message="It's stored on this phone. Try again, or restart the app."
              hint={error.message}
              actionLabel="Retry"
              onAction={retry}
            />
            <OnMount run={onOpened} />
            {atRest ? <OnMount run={onMounted} /> : null}
          </>
        )}
      >
        <OnMount run={onOpened} />
        {atRest ? (
          <SavedTitlesProvider>
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="list/[id]" />
              <Stack.Screen name="[type]/[id]" options={DETAIL_OPTIONS} />
              <Stack.Screen name="(auth)" options={{ presentation: "modal" }} />
            </Stack>
            <PosterFlights />
            <QuickAdd />
            <OnMount run={onMounted} />
          </SavedTitlesProvider>
        ) : null}
      </EventSourcedDbProvider>
      <StartupScreen settle={opened} onSettled={onAtRest} done={mounted} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
