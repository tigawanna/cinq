import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { EmptyScreen } from "@/components/state-screens/EmptyScreen";
import { isApiError } from "@/data-access-layer/api/errors";
import { signOutMutation } from "@/data-access-layer/library/account/queries";
import { t } from "@/locales/text";

/** One line about what went wrong, for under a button. */
export function describeFriendsError(error: unknown): string {
  if (isApiError(error) && error.status === 0) return t("friends.cantReachHint");
  return t("friends.tryLater");
}

/** Instead of what couldn't be loaded. `ErrorScreen` is about movie data. */
export function FriendsProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const router = useRouter();
  const signingIn = useMutation({ ...signOutMutation(), onSuccess: () => router.push("/signin") });
  if (isApiError(error) && error.isUnauthorized) {
    return (
      <EmptyScreen icon="person" tone="tertiary" title={t("friends.signInAgain")} message={t("friends.signInAgainHint")}>
        <ActionButton label={t("common.signIn")} disabled={signingIn.isPending} onPress={() => signingIn.mutate()} />
      </EmptyScreen>
    );
  }
  const isOffline = isApiError(error) && error.status === 0;
  return (
    <EmptyScreen
      icon={isOffline ? "cloud_off" : "close"}
      tone={isOffline ? "tertiary" : "error"}
      title={isOffline ? t("friends.cantReach") : t("errors.somethingWentWrong")}
      message={describeFriendsError(error)}
      actionLabel={t("common.retry")}
      onAction={onRetry}
    />
  );
}
