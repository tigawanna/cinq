import { Stack } from "expo-router";
import { useOpenWatchlist } from "@/data-access-layer/watchlist/use-watchlist";

/**
 * The tab group (Watchlist / Discover / Settings) sits under one Stack, so
 * the title detail screen and auth open above the floating tab bar.
 */
export default function ContainerLayout() {
  useOpenWatchlist();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="[type]/[id]" />
      <Stack.Screen name="(auth)" options={{ presentation: "modal" }} />
    </Stack>
  );
}
