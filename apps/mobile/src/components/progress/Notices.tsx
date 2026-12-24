import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { AlertsCard } from "@/components/alerts/AlertsCard";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { hasCinqServer } from "@/lib/env/client-env";
import { useCatalogueAccess } from "@/store/data-source-store";

/** Why dates may be missing or old, and the offer to turn on alerts. */
export function Notices({ failed }: { failed: boolean }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const access = useCatalogueAccess();
  if (access === "needs_key") {
    return (
      <View style={[styles.notice, { backgroundColor: colors.secondaryContainer }]}>
        <Text style={[styles.noticeText, { color: colors.onSecondaryContainer }]}>
          {`Episodes and release dates come from TMDB. Add your key${hasCinqServer ? ", or use the Cinq server," : ""} to see them.`}
        </Text>
        <ActionButton label="Settings" variant="text" onPress={() => router.navigate("/settings")} />
      </View>
    );
  }
  return (
    <>
      <AlertsCard />
      {failed ? (
        <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.onSurfaceVariant }]}>
          Couldn&apos;t check for new dates. These are the ones on your phone.
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 14, lineHeight: 20, paddingHorizontal: 20, paddingTop: 16 },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 12,
    marginTop: 12,
    paddingLeft: 16,
    paddingRight: 4,
    paddingVertical: 10,
    borderRadius: 20,
  },
  noticeText: { flex: 1, fontSize: 13.5, lineHeight: 19 },
});
