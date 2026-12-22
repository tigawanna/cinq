import { Stack } from "expo-router";
import { useCollectionSync } from "@/data-access-layer/collection/use-collection";

/**
 * The tab group (Collection / Discover / Settings) sits under one Stack, so
 * the title detail screen and auth open above the floating tab bar.
 */
export default function ContainerLayout() {
  useCollectionSync();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="[type]/[id]" />
      <Stack.Screen name="(auth)" options={{ presentation: "modal" }} />
    </Stack>
  );
}
