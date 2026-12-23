import { Stack } from "expo-router";
import { StyleSheet, View } from "react-native";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { EventSourcedDbProvider } from "@/data-access-layer/event-sourced/provider";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/**
 * The tab group (Watchlist / Discover / Settings) sits under one Stack, so
 * the title detail screen and auth open above the floating tab bar. The device
 * database is open for every screen in here.
 */
export default function ContainerLayout() {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <EventSourcedDbProvider
        fallback={<LoadingScreen label="Opening your library…" />}
        errorFallback={({ error, retry }) => (
          <EmptyScreen
            icon="close"
            title="Couldn't open your library"
            message="It's stored on this phone. Try again, or restart the app."
            hint={error.message}
            actionLabel="Retry"
            onAction={retry}
          />
        )}
      >
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="[type]/[id]" />
          <Stack.Screen name="(auth)" options={{ presentation: "modal" }} />
        </Stack>
      </EventSourcedDbProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
