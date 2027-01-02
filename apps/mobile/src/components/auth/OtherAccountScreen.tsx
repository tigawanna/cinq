import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { prepareAccountMutation, signOutMutation } from "@/data-access-layer/library/account/queries";
import type { Reopening } from "@/data-access-layer/library/database/open-library";
import { useReopenLibrary } from "@/data-access-layer/library/provider";
import { disconnectTraktMutation } from "@/data-access-layer/library/trakt/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { t } from "@/locales/text";
import { forgetAccount, useAccount } from "@/store/account-store";
import { usePastedList } from "@/store/pasted-list-store";

/** Opens the choice below as soon as a sync finds out that it is needed. */
export function OtherAccountPrompt() {
  const router = useRouter();
  const isNeeded = useAccount((s) => s.problem === "otherAccount");
  useEffect(() => {
    if (isNeeded) router.push("/other-account");
  }, [isNeeded, router]);
  return null;
}

/** The lists on this phone were synced with another account than the one that is signed in now. */
export function OtherAccountScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { user } = useAuthUser();
  const { email, waiting } = useAccount();
  const reopen = useReopenLibrary();
  const leaving = useMutation({ ...signOutMutation(), onSuccess: () => router.back() });
  const { mutate: disconnectTrakt } = useMutation(disconnectTraktMutation());
  const [isAsking, setIsAsking] = useState(false);
  const mine = user?.email ?? t("account.yourAccount");

  const start = (how: Reopening) => {
    forgetAccount();
    if (how === "empty") {
      // Otherwise the other person's history comes back from there.
      disconnectTrakt();
      usePastedList.setState(usePastedList.getInitialState());
    }
    // All screens start again, so this one goes by itself.
    reopen(how);
  };
  const joining = useMutation({ ...prepareAccountMutation(), onSuccess: () => start("join") });

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <EmptyScreen
        icon="person"
        tone="primary"
        title={t("account.otherTitle")}
        message={email && email !== user?.email ? t("account.otherMessage", { other: email, mine }) : t("account.otherMessageUnknown", { mine })}
        hint={joining.isError ? t("account.couldntAdd") : undefined}
      >
        <MutationButton
          mutation={joining}
          label={t("account.addToMine")}
          pendingLabel={t("account.adding")}
          variant="filled"
          onPress={() => joining.mutate()}
        />
        <ActionButton label={t("account.startAgain")} variant="tonal" onPress={() => setIsAsking(true)} />
        <ActionButton label={t("common.signOut")} variant="text" disabled={leaving.isPending} onPress={() => leaving.mutate()} />
      </EmptyScreen>
      {isAsking ? (
        <Portal>
          <AppDialog visible onDismiss={() => setIsAsking(false)} style={{ backgroundColor: colors.surfaceContainerHigh }}>
            <Dialog.Title>{t("account.startAgainQuestion")}</Dialog.Title>
            <Dialog.Content style={styles.dialog}>
              <Text style={[styles.text, { color: colors.onSurfaceVariant }]}>{t("account.startAgainWarning")}</Text>
              {waiting > 0 ? (
                <Text style={[styles.text, { color: colors.error }]}>{t("account.startAgainLoses", { count: waiting })}</Text>
              ) : null}
            </Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setIsAsking(false)}>{t("common.cancel")}</Button>
              <Button textColor={colors.error} onPress={() => start("empty")}>
                {t("account.startAgain")}
              </Button>
            </Dialog.Actions>
          </AppDialog>
        </Portal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  dialog: { gap: 12 },
  text: { fontSize: 14, lineHeight: 20 },
});
