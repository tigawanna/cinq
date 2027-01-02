import { revalidateLogic } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { AppBar } from "@/components/shared/ui/AppBar";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { isApiError } from "@/data-access-layer/api/errors";
import { toInviteCode } from "@/data-access-layer/friends/friend-lists";
import { acceptInviteMutation, inviteQuery } from "@/data-access-layer/friends/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { useAppForm } from "@/lib/tanstack/form";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { t } from "@/locales/text";
import { describeFriendsError, FriendsProblem } from "./FriendsProblem";
import { useMyName } from "./use-my-name";

const codeSchema = z.object({ code: z.string().refine((text) => toInviteCode(text) !== null, t("friends.notACode")) });

/** Becoming friends with the code that somebody sent you. First it says whose it is. */
export function JoinScreen({ me, initialCode }: { me: string; initialCode: string | null }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <AppBar title={t("friends.join")} onBack={() => (router.canGoBack() ? router.back() : router.replace("/lists"))} />
      {code ? <Invite key={code} me={me} code={code} onOtherCode={() => setCode(null)} /> : <CodeForm onCode={setCode} />}
    </View>
  );
}

function CodeForm({ onCode }: { onCode: (code: string) => void }) {
  const { colors } = useAppTheme();
  const form = useAppForm({
    defaultValues: { code: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: codeSchema },
    onSubmit: ({ value }) => {
      const code = toInviteCode(value.code);
      if (code) onCode(code);
    },
  });
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[contentWidth.form, styles.form]}>
      <Text style={[styles.text, { color: colors.onSurfaceVariant }]}>{t("friends.enterCodeHint")}</Text>
      <form.AppField name="code">
        {(field) => (
          <field.TextField
            label={t("friends.code")}
            autoFocus
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect={false}
            maxLength={12}
            returnKeyType="done"
            onSubmitEditing={() => void form.handleSubmit()}
          />
        )}
      </form.AppField>
      <form.AppForm>
        <form.SubmitButton label={t("common.next")} />
      </form.AppForm>
    </ScrollView>
  );
}

function Invite({ me, code, onOtherCode }: { me: string; code: string; onOtherCode: () => void }) {
  const router = useRouter();
  const { data: friend, error, refetch } = useQuery(inviteQuery(me, code));
  const { withName, dialog } = useMyName(me);
  const joining = useMutation({
    ...acceptInviteMutation(),
    onSuccess: () => router.dismissTo({ pathname: "/lists", params: { part: "friends" } }),
  });
  const failed = joining.error ?? error;
  const otherCode = <ActionButton label={t("friends.otherCode")} variant="outlined" onPress={onOtherCode} />;

  // Used by someone else between looking and joining, too.
  if (isApiError(failed) && failed.isNotFound) {
    return (
      <EmptyScreen icon="schedule" title={t("friends.codeOver")} message={t("friends.codeOverHint")}>
        {otherCode}
      </EmptyScreen>
    );
  }
  if (!friend) return error ? <FriendsProblem error={error} onRetry={() => void refetch()} /> : <LoadingScreen />;
  if (friend.uid === me) {
    return (
      <EmptyScreen icon="person" title={t("friends.ownCode")} message={t("friends.ownCodeHint")}>
        {otherCode}
      </EmptyScreen>
    );
  }
  return (
    <>
      <EmptyScreen
        icon="group"
        tone="primary"
        title={t("friends.wantsToShare", { name: friend.name })}
        message={t("friends.joinHint")}
        hint={joining.error ? describeFriendsError(joining.error) : undefined}
      >
        <MutationButton
          mutation={joining}
          label={t("friends.becomeFriends")}
          pendingLabel={t("friends.joining")}
          onPress={() => withName(() => joining.mutate(code))}
        />
      </EmptyScreen>
      {dialog}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  form: { paddingHorizontal: 20, paddingTop: 8, gap: 16 },
  text: { fontSize: 15, lineHeight: 21 },
});
