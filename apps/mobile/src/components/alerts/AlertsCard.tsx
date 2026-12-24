import { StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { useAlertsSwitch } from "@/data-access-layer/event-sourced-sqlite/alerts/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** Offers release alerts once. The phone's own question only follows after "Turn on". */
export function AlertsCard() {
  const { colors } = useAppTheme();
  const { isAnswered, isPending, setIsOn } = useAlertsSwitch();
  if (isAnswered) return null;
  return (
    <View style={[styles.card, { backgroundColor: colors.secondaryContainer }]}>
      <View style={styles.row}>
        <AppIcon name="notifications_active" size={24} color={colors.onSecondaryContainer} />
        <Text style={[styles.text, { color: colors.onSecondaryContainer }]}>
          Get an alert when something you saved comes out: new episodes, and movies in theatres or on digital.
        </Text>
      </View>
      <View style={styles.actions}>
        <ActionButton label="Not now" variant="text" disabled={isPending} onPress={() => setIsOn(false)} />
        <ActionButton label="Turn on" disabled={isPending} onPress={() => setIsOn(true)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 12, marginTop: 12, padding: 16, borderRadius: 20, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  text: { flex: 1, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
