import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { AppState } from "react-native";

/**
 * Checks for news when you come back to a screen, or to the app, unless it was just done. The tabs stay mounted, so
 * without this only a pull would.
 */
export function useRefreshOnReturn(queryKey: QueryKey) {
  const client = useQueryClient();
  const key = JSON.stringify(queryKey);
  useFocusEffect(
    useCallback(() => {
      const refresh = () =>
        void client.refetchQueries({ queryKey: JSON.parse(key) as QueryKey, exact: true, stale: true }, { cancelRefetch: false });
      refresh();
      const subscription = AppState.addEventListener("change", (state) => (state === "active" ? refresh() : undefined));
      return () => subscription.remove();
    }, [client, key]),
  );
}
