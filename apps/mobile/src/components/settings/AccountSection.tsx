import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useSyncStatus } from "jazz-tools/expo";
import { useState } from "react";
import { Keyboard, StyleSheet, Switch, Text, View } from "react-native";
import { Button, Dialog, HelperText, Portal, TextInput } from "react-native-paper";
import { AppDialog, useAboveKeyboard } from "@/components/shared/ui/AppDialog";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { describeAuthError } from "@/data-access-layer/auth/auth-api";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { AccountError, deleteAccount, leaveAccount } from "@/data-access-layer/library/account/account-session";
import { useSharedSettingsSwitch } from "@/data-access-layer/library/settings/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { t } from "@/locales/text";
import { useSignedIn } from "@/store/signed-in-store";
import { Divider, Row, settingsStyles } from "./settings-ui";

/** The account: offered where there is a server, and never needed. */
export function AccountSection() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { available } = useAuthUser();
  const isSignedIn = useSignedIn((s) => s.isSignedIn);
  if (!isSignedIn && !available) return null;
  return (
    <View style={[settingsStyles.card, { backgroundColor: colors.surfaceContainerLow }]}>
      {isSignedIn ? (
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

function useSyncText() {
  const { link, pendingUploads, synced } = useSyncStatus();
  if (synced) return t("account.allSaved");
  const isOffline = link.state === "offline";
  if (pendingUploads === 0) return isOffline ? t("account.offlineAllSaved") : t("account.connecting");
  return isOffline
    ? t("account.offlineChanges", { count: pendingUploads })
    : t("account.savingChanges", { count: pendingUploads });
}

function SignedIn() {
  const { colors } = useAppTheme();
  const { user } = useAuthUser();
  const syncText = useSyncText();
  const shared = useSharedSettingsSwitch();
  const [isDeleting, setIsDeleting] = useState(false);
  const leaving = useMutation({ networkMode: "always", mutationFn: leaveAccount });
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
          <Text style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>{syncText}</Text>
        </View>
      </View>
      <Divider />
      <Row
        icon="settings"
        title={t("account.sameSettings")}
        subtitle={t("account.sameSettingsHint")}
        trailing={
          <Switch
            accessibilityLabel={t("account.sameSettings")}
            value={shared.isShared}
            disabled={shared.isPending}
            onValueChange={shared.setIsShared}
            trackColor={{ false: colors.surfaceContainerHighest, true: colors.primary }}
            thumbColor={shared.isShared ? colors.onPrimary : colors.outline}
          />
        }
      />
      <Divider />
      <Row
        icon="logout"
        title={t("common.signOut")}
        subtitle={
          leaving.error instanceof AccountError
            ? leaving.error.message
            : t("account.signOutHint")
        }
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
  const deleting = useMutation({ mutationFn: deleteAccount });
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
