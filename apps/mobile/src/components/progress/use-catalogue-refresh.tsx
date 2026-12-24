import { useMutation } from "@tanstack/react-query";
import { RefreshControl } from "react-native";
import { refreshCatalogueMutation } from "@/data-access-layer/event-sourced-sqlite/progress/queries";
import { useListsDb } from "@/data-access-layer/event-sourced-sqlite/provider";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** Pull down to ask TMDB for new dates of everything you saved. */
export function useCatalogueRefresh() {
  const { colors } = useAppTheme();
  const refresh = useMutation(refreshCatalogueMutation(useListsDb()));
  return {
    failed: refresh.isError,
    refreshControl: (
      <RefreshControl
        refreshing={refresh.isPending}
        onRefresh={() => refresh.mutate()}
        colors={[colors.primary]}
        tintColor={colors.primary}
        progressBackgroundColor={colors.surfaceContainerHigh}
      />
    ),
  };
}
