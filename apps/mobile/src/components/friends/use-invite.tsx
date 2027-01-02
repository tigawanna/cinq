import { useMutation } from "@tanstack/react-query";
import { Share, StyleSheet, Text } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { showInviteCode } from "@/data-access-layer/friends/friend-lists";
import { createInviteMutation } from "@/data-access-layer/friends/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";
import { describeFriendsError } from "./FriendsProblem";
import { useMyName } from "./use-my-name";

/** Makes a code for one person, and shows it to send on. Show `dialog` on the same screen. */
export function useInvite(me: string) {
  const { colors } = useAppTheme();
  const { withName, dialog: nameDialog } = useMyName(me);
  const { mutate: create, reset, data: invite, error, isIdle } = useMutation(createInviteMutation());
  const code = invite ? showInviteCode(invite.code) : "";
  return {
    invite: () => withName(() => create()),
    dialog: isIdle ? (
      nameDialog
    ) : (
      <Portal>
        <AppDialog visible onDismiss={reset} style={{ backgroundColor: colors.surfaceContainerHigh }}>
          <Dialog.Title>{t("friends.inviteAFriend")}</Dialog.Title>
          <Dialog.Content style={styles.content}>
            {error ? (
              <Text accessibilityLiveRegion="polite" style={[styles.text, { color: colors.error }]}>
                {describeFriendsError(error)}
              </Text>
            ) : (
              <>
                <Text
                  selectable
                  accessibilityLiveRegion="polite"
                  style={[styles.code, { color: colors.onSurface, backgroundColor: colors.surfaceContainerHighest }]}
                >
                  {code || "…"}
                </Text>
                <Text style={[styles.text, { color: colors.onSurfaceVariant }]}>{t("friends.codeHint")}</Text>
              </>
            )}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={reset}>{t("common.close")}</Button>
            {error ? (
              <Button onPress={() => create()}>{t("common.tryAgain")}</Button>
            ) : (
              <Button
                disabled={!code}
                onPress={() => void Share.share({ message: t("friends.inviteText", { code }) }).catch(() => undefined)}
              >
                {t("friends.sendCode")}
              </Button>
            )}
          </Dialog.Actions>
        </AppDialog>
      </Portal>
    ),
  };
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  code: {
    fontSize: 30,
    fontWeight: "700",
    letterSpacing: 2,
    textAlign: "center",
    paddingVertical: 18,
    borderRadius: 16,
    overflow: "hidden",
  },
  text: { fontSize: 14, lineHeight: 20 },
});
