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
          title="Not signed in"
          subtitle="Your lists are on this phone only. Sign in to have them on all your phones."
          trailing={<ActionButton label="Sign in" variant="filled" onPress={() => router.push("/signin")} />}
        />
      )}
    </View>
  );
}

function useSyncText() {
  const { link, pendingUploads, synced } = useSyncStatus();
  if (synced) return "Everything is saved to your account.";
  const isOffline = link.state === "offline";
  if (pendingUploads === 0) return isOffline ? "Offline. Nothing is waiting to be saved." : "Connecting…";
  const changes = `${pendingUploads} change${pendingUploads === 1 ? "" : "s"}`;
  return isOffline ? `Offline. ${changes} will be saved to your account later.` : `Saving ${changes}…`;
}

function SignedIn() {
  const { colors } = useAppTheme();
  const { user } = useAuthUser();
  const syncText = useSyncText();
  const shared = useSharedSettingsSwitch();
  const [isDeleting, setIsDeleting] = useState(false);
  const leaving = useMutation({ networkMode: "always", mutationFn: leaveAccount });
  const name = user?.displayName || user?.email || "Your account";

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
        title="Same settings on all your phones"
        subtitle="Theme, colours and country. Turn it off to give this phone its own."
        trailing={
          <Switch
            accessibilityLabel="Same settings on all your phones"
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
        title="Sign out"
        subtitle={
          leaving.error instanceof AccountError
            ? leaving.error.message
            : "Your lists stay in your account, and leave this phone."
        }
        trailing={
          <MutationButton
            mutation={leaving}
            label="Sign out"
            pendingLabel="Signing out…"
            variant="tonal"
            onPress={() => leaving.mutate()}
          />
        }
      />
      <Divider />
      <Row
        icon="delete"
        title="Delete account"
        subtitle="Deletes your account and everything in it, on all your phones."
        trailing={
          <ActionButton label="Delete" variant="text" disabled={leaving.isPending} onPress={() => setIsDeleting(true)} />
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
        <Dialog.Title>Delete your account?</Dialog.Title>
        <Dialog.Content style={styles.dialog}>
          <Text style={[styles.dialogText, { color: colors.onSurfaceVariant }]}>
            Your lists, what you watched and your settings are deleted everywhere. This can&apos;t be undone. To keep a
            copy, export your lists first.
          </Text>
          <TextInput
            mode="outlined"
            label="Your password"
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
            Cancel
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
            Delete everything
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
