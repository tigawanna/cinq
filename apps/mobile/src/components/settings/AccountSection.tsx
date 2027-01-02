import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { Button, Dialog, HelperText, Portal, TextInput } from "react-native-paper";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { AppDialog, useAboveKeyboard } from "@/components/shared/ui/AppDialog";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { describeAuthError } from "@/data-access-layer/auth/auth-api";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { deleteAccountMutation, signOutMutation, syncNow } from "@/data-access-layer/library/account/queries";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { formatAgoInline } from "@/lib/format-ago";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { t } from "@/locales/text";
import { useAccount } from "@/store/account-store";
import { useTrakt } from "@/store/trakt-store";
import { Divider, Row, settingsStyles } from "./settings-ui";

/** The account: offered where there is a server, and never needed. */
export function AccountSection() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { available, user } = useAuthUser();
  if (!available) return null;
  return (
    <View style={[settingsStyles.card, { backgroundColor: colors.surfaceContainerLow }]}>
      {user ? (
        <SignedIn />
      ) : (
        <Row
          icon="person"
          title={t("account.notSignedIn")}
          subtitle={t("account.notSignedInHint")}
          trailing={<ActionButton label={t("common.signIn")} variant="filled" onPress={() => router.push("/signin")} />}
        />
      )}
    </View>
  );
}

/** How syncing goes, in words for the user. */
function describeSync({ problem, isSyncing, syncedAt, waiting, refused }: ReturnType<typeof useAccount.getState>) {
  if (problem === "signedOut") return t("account.signInAgain");
  if (problem === "otherAccount") return t("account.otherHint");
  if (isSyncing) return t("account.syncing");
  const parts: string[] = [];
  if (problem === "offline") parts.push(t("account.offline"));
  else if (problem === "server") parts.push(t("account.serverProblem"));
  else if (syncedAt !== null) parts.push(t("account.synced", { ago: formatAgoInline(syncedAt) }));
  if (problem !== null && waiting > 0) parts.push(t("account.waiting", { count: waiting }));
  if (refused > 0) parts.push(t("account.refused", { count: refused }));
  return parts.join(" ");
}

function ListsRow() {
  const router = useRouter();
  const account = useAccount();
  const signingIn = useMutation({ ...signOutMutation(), onSuccess: () => router.push("/signin") });
  let button = <ActionButton label={t("account.syncNow")} variant="text" disabled={account.isSyncing} onPress={syncNow} />;
  if (account.problem === "signedOut") {
    button = <ActionButton label={t("common.signIn")} variant="tonal" disabled={signingIn.isPending} onPress={() => signingIn.mutate()} />;
  } else if (account.problem === "otherAccount") {
    button = <ActionButton label={t("account.choose")} variant="tonal" onPress={() => router.push("/other-account")} />;
  }
  return <Row icon="sync" title={t("backup.yourLists")} subtitle={describeSync(account)} trailing={button} />;
}

/** The account has lists only. Trakt has what was watched, and each phone needs it. */
function WatchedRow() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const isInSync = useTrakt((s) => s.isConnected && s.isInSync);
  if (isInSync) return null;
  return (
    <>
      <Divider />
      <Pressable
        onPress={() => router.push("/trakt")}
        accessibilityRole="button"
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      >
        <Row
          icon="check"
          title={t("account.whatYouWatched")}
          subtitle={t("account.whatYouWatchedHint")}
          trailing={<AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />}
        />
      </Pressable>
    </>
  );
}

function SignedIn() {
  const { colors } = useAppTheme();
  const { user } = useAuthUser();
  const [isDeleting, setIsDeleting] = useState(false);
  const leaving = useMutation(signOutMutation());
  const name = user?.displayName || user?.email || t("account.yourAccount");

  return (
    <>
      <View style={[settingsStyles.row, styles.account]}>
        <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
          <Text style={[styles.avatarText, { color: colors.onPrimary }]}>{name.trim().charAt(0).toUpperCase()}</Text>
        </View>
        <View style={settingsStyles.rowText}>
          <Text numberOfLines={1} style={[styles.accountName, { color: colors.onSurface }]}>
            {name}
          </Text>
          {name === user?.email ? null : (
            <Text style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>{user?.email}</Text>
          )}
        </View>
      </View>
      <Divider />
      <ListsRow />
      <WatchedRow />
      <Divider />
      <Row
        icon="logout"
        title={t("common.signOut")}
        subtitle={t("account.signOutHint")}
        trailing={
          <MutationButton
            mutation={leaving}
            label={t("common.signOut")}
            pendingLabel={t("account.signingOut")}
            variant="tonal"
            onPress={() => leaving.mutate()}
          />
        }
      />
      <Divider />
      <Row
        icon="delete"
        title={t("account.deleteAccount")}
        subtitle={t("account.deleteHint")}
        trailing={
          <ActionButton label={t("common.delete")} variant="text" disabled={leaving.isPending} onPress={() => setIsDeleting(true)} />
        }
      />
      {isDeleting ? <DeleteAccountDialog onDismiss={() => setIsDeleting(false)} /> : null}
    </>
  );
}

function DeleteAccountDialog({ onDismiss }: { onDismiss: () => void }) {
  const close = () => {
    Keyboard.dismiss();
    onDismiss();
  };
  const { colors } = useAppTheme();
  const aboveKeyboard = useAboveKeyboard();
  const [password, setPassword] = useState("");
  const deleting = useMutation(deleteAccountMutation());
  return (
    <Portal>
      <AppDialog
        visible
        dismissable={!deleting.isPending}
        onDismiss={close}
        style={[aboveKeyboard, { backgroundColor: colors.surfaceContainerHigh }]}
      >
        <Dialog.Title>{t("account.deleteYourAccount")}</Dialog.Title>
        <Dialog.Content style={styles.dialog}>
          <Text style={[styles.dialogText, { color: colors.onSurfaceVariant }]}>
            {t("account.deleteWarning")}
          </Text>
          <TextInput
            mode="outlined"
            label={t("account.yourPassword")}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
          />
          <HelperText type="error" visible={deleting.isError}>
            {deleting.isError ? describeAuthError(deleting.error) : ""}
          </HelperText>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={close} disabled={deleting.isPending}>
            {t("common.cancel")}
          </Button>
          <Button
            textColor={colors.error}
            loading={deleting.isPending}
            disabled={password.length === 0 || deleting.isPending}
            onPress={() => {
              Keyboard.dismiss();
              deleting.mutate(password);
            }}
          >
            {t("account.deleteEverything")}
          </Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  account: { paddingVertical: 16 },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 22, fontWeight: "800" },
  accountName: { fontSize: 17, fontWeight: "700" },
  dialog: { gap: 12 },
  dialogText: { fontSize: 14, lineHeight: 20 },
});
