import { FALLBACK_COUNTRY } from "@cinq/tmdb";
import { useState } from "react";
import { FlatList, Linking, Pressable, StyleSheet, Switch, Text } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { useAlertsSwitch } from "@/data-access-layer/library/alerts/queries";
import { useSettings } from "@/data-access-layer/library/provider";
import { useChangeSettings, useRegion } from "@/data-access-layer/library/settings/queries";
import { phoneRegion } from "@/data-access-layer/library/settings/settings-rows";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { COUNTRIES, countryName } from "@/lib/countries";
import { Divider, Row, Section } from "./settings-ui";

/** Alerts for saved titles, and whose release dates to use. */
export function ReleasesSection() {
  const { colors } = useAppTheme();
  const { isOn, isBlocked, isPending, setIsOn } = useAlertsSwitch();
  const region = useRegion();
  const [isChoosing, setIsChoosing] = useState(false);

  return (
    <Section title="Releases">
      <Row
        icon="notifications"
        title="Alerts"
        subtitle={
          isBlocked
            ? "Your phone's settings block notifications from Cinq."
            : "New episodes, and saved movies that come to theatres or digital"
        }
        trailing={
          isBlocked ? (
            <ActionButton label="Allow" variant="text" onPress={() => void Linking.openSettings()} />
          ) : (
            <Switch
              accessibilityLabel="Release alerts"
              value={isOn}
              disabled={isPending}
              onValueChange={setIsOn}
              trackColor={{ false: colors.surfaceContainerHighest, true: colors.primary }}
              thumbColor={isOn ? colors.onPrimary : colors.outline}
            />
          )
        }
      />
      <Divider />
      <Pressable
        onPress={() => setIsChoosing(true)}
        accessibilityRole="button"
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      >
        <Row
          icon="public"
          title="Release dates for"
          subtitle={
            region === FALLBACK_COUNTRY
              ? countryName(region)
              : `${countryName(region)}. If TMDB has no date there, you see the one for the United States.`
          }
          trailing={<AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />}
        />
      </Pressable>
      {isChoosing ? <CountryDialog onDismiss={() => setIsChoosing(false)} /> : null}
    </Section>
  );
}

function CountryDialog({ onDismiss }: { onDismiss: () => void }) {
  const { colors } = useAppTheme();
  const { region } = useSettings();
  const change = useChangeSettings();
  const options = [{ code: null, name: `Same as this phone (${countryName(phoneRegion())})` }, ...COUNTRIES];
  return (
    <Portal>
      <AppDialog visible onDismiss={onDismiss} style={[styles.dialog, { backgroundColor: colors.surfaceContainerHigh }]}>
        <Dialog.Title>Release dates for</Dialog.Title>
        <Dialog.ScrollArea style={styles.list}>
          <FlatList
            data={options}
            keyExtractor={(option) => option.code ?? "phone"}
            renderItem={({ item }) => {
              const isSelected = item.code === region;
              return (
                <Pressable
                  onPress={() => {
                    change({ region: item.code });
                    onDismiss();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
                  style={styles.option}
                >
                  <Text style={[styles.name, { color: colors.onSurface }]}>{item.name}</Text>
                  {isSelected ? <AppIcon name="check" size={22} color={colors.primary} /> : null}
                </Pressable>
              );
            }}
          />
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Cancel</Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: "80%" },
  list: { paddingHorizontal: 0, flexShrink: 1 },
  option: { flexDirection: "row", alignItems: "center", minHeight: 48, paddingHorizontal: 24, gap: 12 },
  name: { flex: 1, fontSize: 15 },
});
