import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import type { ApiError } from "@/data-access-layer/api/errors";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { StateLayout } from "./StateLayout";
import { TooManyRequestsScreen } from "./TooManyRequestsScreen";

function describe(error: ApiError | undefined): { title: string; message: string; hint?: string } {
  if (!error) return { title: "Something went wrong", message: "We couldn't load this." };
  switch (true) {
    case error.status === 0:
      return {
        title: "Can't reach Cinq",
        message: "Check your connection and try again.",
        hint: error.code === "network_error" ? error.message : undefined,
      };
    case error.status === 401:
      return {
        title: "Session expired",
        message: "Sign in again to keep browsing.",
      };
    case error.status === 404:
      return { title: "Not found", message: "This title doesn't exist (anymore)." };
    case error.status === 502 || error.status === 503:
      return {
        title: "The movie database is having a moment",
        message: "Our upstream provider didn't answer. Try again shortly.",
      };
    default:
      return { title: "Something went wrong", message: error.message };
  }
}

/** Error state for a failed load. Routes 429 to the dedicated rate-limit screen. */
export function ErrorScreen({ error, onRetry }: { error: ApiError | undefined; onRetry?: () => void }) {
  const { user } = useAuthUser();
  if (error?.isRateLimited) {
    return (
      <TooManyRequestsScreen retryAfter={error.retryAfter} onRetry={onRetry} signedIn={!!user} />
    );
  }
  const { title, message, hint } = describe(error);
  return (
    <StateLayout icon="close" tone="error" title={title} message={message} hint={hint}>
      {onRetry ? <ActionButton label="Retry" onPress={onRetry} variant="filled" /> : null}
    </StateLayout>
  );
}
