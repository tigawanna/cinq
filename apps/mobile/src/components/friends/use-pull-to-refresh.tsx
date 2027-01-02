import { useState } from "react";
import { RefreshControl } from "react-native";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** Spins only for a pull, not when a screen checks for news by itself. */
export function usePullToRefresh(refetch: () => Promise<unknown>) {
  const { colors } = useAppTheme();
  const [isPulled, setIsPulled] = useState(false);
  return (
    <RefreshControl
      refreshing={isPulled}
      onRefresh={() => {
        setIsPulled(true);
        void refetch().finally(() => setIsPulled(false));
      }}
      colors={[colors.primary]}
      progressBackgroundColor={colors.surfaceContainerHigh}
    />
  );
}
