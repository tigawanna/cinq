import type { Friend } from "@cinq/api/contract";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Divider, Row, Section, settingsStyles } from "@/components/settings/settings-ui";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { AppBar } from "@/components/shared/ui/AppBar";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { friendsQuery, removeFriendMutation } from "@/data-access-layer/friends/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { t } from "@/locales/text";
import { Avatar } from "./Avatar";
import { describeFriendsError, FriendsProblem } from "./FriendsProblem";
import { useInvite } from "./use-invite";
import { useMyName } from "./use-my-name";

/** Who your friends are, the name they see of you, and how to get more of them. */
export function FriendsScreen({ me }: { me: string }) {
  const { colors } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  const router = useRouter();
  const { data: friends, error, refetch } = useQuery(friendsQuery(me));
  const { invite, dialog: inviteDialog } = useInvite(me);
  const { name, change, dialog: nameDialog } = useMyName(me);
  const [leaving, setLeaving] = useState<Friend | null>(null);

  let body: ReactNode;
  if (!friends) body = error ? <FriendsProblem error={error} onRetry={() => void refetch()} /> : <LoadingScreen />;
  else {
    body = (
      <ScrollView contentContainerStyle={[contentWidth.rows, styles.content, { paddingBottom: bottom + 24 }]}>
        <View style={styles.buttons}>
          <ActionButton label={t("friends.inviteAFriend")} onPress={invite} />
          <ActionButton label={t("friends.enterCode")} variant="outlined" onPress={() => router.push("/join")} />
        </View>
        <Section title={t("friends.you")}>
          <Row
            icon="person"
            title={name ?? t("friends.noName")}
            subtitle={t("friends.yourNameHint")}
            trailing={<ActionButton label={t("friends.changeName")} variant="text" onPress={change} />}
          />
        </Section>
        {friends.length > 0 ? (
          <Section title={t("friends.friends")}>
            {friends.map((friend, index) => (
              <View key={friend.uid}>
                {index > 0 ? <Divider /> : null}
                <View style={settingsStyles.row}>
                  <Avatar name={friend.name} />
                  <Text numberOfLines={1} style={[settingsStyles.rowTitle, styles.name, { color: colors.onSurface }]}>
                    {friend.name}
                  </Text>
                  <ActionButton label={t("common.remove")} variant="text" onPress={() => setLeaving(friend)} />
                </View>
              </View>
            ))}
          </Section>
        ) : (
          <EmptyScreen icon="group" title={t("friends.noFriends")} message={t("friends.noFriendsHint")} />
        )}
      </ScrollView>
    );
  }
  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <AppBar title={t("friends.friends")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/lists"))} />
      {body}
      {inviteDialog ?? nameDialog}
      {leaving ? <RemoveDialog friend={leaving} onDismiss={() => setLeaving(null)} /> : null}
    </View>
  );
}

function RemoveDialog({ friend, onDismiss }: { friend: Friend; onDismiss: () => void }) {
  const { colors } = useAppTheme();
  const removing = useMutation(removeFriendMutation());
  return (
    <Portal>
      <AppDialog visible onDismiss={onDismiss} style={{ backgroundColor: colors.surfaceContainerHigh }}>
        <Dialog.Title>{t("friends.removeQuestion", { name: friend.name })}</Dialog.Title>
        <Dialog.Content>
          <Text style={[styles.text, { color: colors.onSurfaceVariant }]}>{t("friends.removeHint", { name: friend.name })}</Text>
          {removing.isError ? (
            <Text accessibilityLiveRegion="polite" style={[styles.text, { color: colors.error }]}>
              {describeFriendsError(removing.error)}
            </Text>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{t("common.cancel")}</Button>
          <Button
            textColor={colors.error}
            disabled={removing.isPending}
            onPress={() => removing.mutate(friend, { onSuccess: onDismiss })}
          >
            {t("common.remove")}
          </Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 8, gap: 20 },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  name: { flex: 1 },
  text: { fontSize: 14, lineHeight: 20 },
});
