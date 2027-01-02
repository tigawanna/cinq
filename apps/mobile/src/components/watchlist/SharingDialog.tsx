import { useMutation, useQuery } from "@tanstack/react-query";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { useInvite } from "@/components/friends/use-invite";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { friendsQuery } from "@/data-access-layer/friends/queries";
import { useLibrary, useLibraryDb } from "@/data-access-layer/library/provider";
import { shareWatchlistMutation } from "@/data-access-layer/library/watchlist-queries";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";

const CHOICES = [
  { visibility: "private", icon: "lock", label: t("sharing.onlyMe"), hint: t("sharing.onlyMeHint") },
  { visibility: "friends", icon: "group", label: t("sharing.friends"), hint: t("sharing.friendsHint") },
] as const satisfies { visibility: string; icon: AppIconName; label: string; hint: string }[];

/** Who else can see a list. Each choice counts at once. */
export function SharingDialog({ id, me, onDismiss }: { id: string; me: string; onDismiss: () => void }) {
  const { colors } = useAppTheme();
  const db = useLibraryDb();
  const sharing = useLibrary().sharing.get(id);
  const { mutate: share, isError } = useMutation(shareWatchlistMutation(db));
  const { data: friends } = useQuery(friendsQuery(me));
  const { invite, dialog: inviteDialog } = useInvite(me);
  const showsStatus = sharing?.show_status ?? false;
  if (inviteDialog) return inviteDialog;

  return (
    <Portal>
      <AppDialog visible onDismiss={onDismiss} style={{ backgroundColor: colors.surfaceContainerHigh }}>
        <Dialog.Title>{t("sharing.whoCanSee")}</Dialog.Title>
        <Dialog.Content style={styles.content}>
          <View accessibilityRole="radiogroup">
            {CHOICES.map(({ visibility, icon, label, hint }) => {
              const isOn = visibility === (sharing?.visibility ?? "private");
              return (
                <Pressable
                  key={visibility}
                  // What they have watched is a choice of its own, each time.
                  onPress={() => (isOn ? undefined : share({ id, visibility, show_status: false }))}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isOn }}
                  android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
                  style={[styles.choice, isOn && { backgroundColor: colors.secondaryContainer }]}
                >
                  <AppIcon name={icon} size={24} color={isOn ? colors.onSecondaryContainer : colors.onSurfaceVariant} />
                  <View style={styles.choiceText}>
                    <Text style={[styles.label, { color: isOn ? colors.onSecondaryContainer : colors.onSurface }]}>{label}</Text>
                    <Text style={[styles.hint, { color: isOn ? colors.onSecondaryContainer : colors.onSurfaceVariant }]}>{hint}</Text>
                  </View>
                  {isOn ? <AppIcon name="check" size={22} color={colors.onSecondaryContainer} /> : null}
                </Pressable>
              );
            })}
          </View>
          {sharing ? (
            <View style={styles.status}>
              <View style={styles.choiceText}>
                <Text style={[styles.label, { color: colors.onSurface }]}>{t("sharing.showWatched")}</Text>
                <Text style={[styles.hint, { color: colors.onSurfaceVariant }]}>{t("sharing.showWatchedHint")}</Text>
              </View>
              <Switch
                accessibilityLabel={t("sharing.showWatched")}
                value={showsStatus}
                onValueChange={(show_status) => share({ id, visibility: sharing.visibility, show_status })}
                trackColor={{ false: colors.surfaceContainerHighest, true: colors.primary }}
                thumbColor={showsStatus ? colors.onPrimary : colors.outline}
              />
            </View>
          ) : null}
          {sharing && friends?.length === 0 ? (
            <View style={styles.nobody}>
              <Text style={[styles.hint, { color: colors.onSurfaceVariant }]}>{t("sharing.nobodyYet")}</Text>
              <ActionButton label={t("friends.inviteAFriend")} variant="tonal" onPress={invite} />
            </View>
          ) : null}
          {isError ? (
            <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.error }]}>
              {t("lists.couldntSave")}
            </Text>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{t("common.close")}</Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { gap: 12, paddingHorizontal: 12 },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 16,
    overflow: "hidden",
  },
  choiceText: { flex: 1, gap: 2 },
  label: { fontSize: 16, fontWeight: "600" },
  hint: { fontSize: 13, lineHeight: 18 },
  status: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 12 },
  nobody: { gap: 10, paddingHorizontal: 12, alignItems: "flex-start" },
});
