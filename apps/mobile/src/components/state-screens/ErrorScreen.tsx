import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import type { ApiError } from "@/data-access-layer/api/errors";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { useDataSource, type DataSource } from "@/store/data-source-store";
import { StateLayout } from "./StateLayout";
import { TooManyRequestsScreen } from "./TooManyRequestsScreen";

function describe(
  error: ApiError | undefined,
  source: DataSource,
): { title: string; message: string; hint?: string } {
  if (!error) return { title: "Something went wrong", message: "We couldn't load this." };
  switch (true) {
    case error.status === 0:
      return {
        title: source === "server" ? "Can't reach Cinq" : "Can't reach TMDB",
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

/** Calls `onRetry` when the user changes the data source or key while an error is on screen. */
function useRetryOnSourceChange(onRetry: (() => void) | undefined) {
  const revision = useDataSource((s) => s.revision);
  const seen = useRef(revision);
  useEffect(() => {
    if (seen.current === revision) return;
    seen.current = revision;
    onRetry?.();
  }, [revision, onRetry]);
}

/**
 * Error state for a failed load. Routes 429 to the dedicated rate-limit screen,
 * and a missing or rejected TMDB key to Settings.
 */
export function ErrorScreen({ error, onRetry }: { error: ApiError | undefined; onRetry?: () => void }) {
  const router = useRouter();
  const { user } = useAuthUser();
  const source = useDataSource((s) => s.source);
  useRetryOnSourceChange(onRetry);

  if (error?.code === "missing_key" || error?.code === "invalid_key") {
    const missing = error.code === "missing_key";
    return (
      <StateLayout
        icon="key"
        tone={missing ? "primary" : "error"}
        title={missing ? "Add your TMDB key" : "TMDB rejected your key"}
        message={
          missing
            ? "Cinq gets movies and shows straight from TMDB. Add a free key, or switch to the Cinq server."
            : "Remove it and add a new one, or switch to the Cinq server."
        }
      >
        <ActionButton
          label="Open settings"
          onPress={() => router.navigate("/settings")}
          variant="filled"
        />
      </StateLayout>
    );
  }
  if (error?.isRateLimited) {
    return (
      <TooManyRequestsScreen retryAfter={error.retryAfter} onRetry={onRetry} signedIn={source === "server" ? !!user : undefined} />
    );
  }
  const { title, message, hint } = describe(error, source);
  return (
    <StateLayout icon="close" tone="error" title={title} message={message} hint={hint}>
      {onRetry ? <ActionButton label="Retry" onPress={onRetry} variant="filled" /> : null}
    </StateLayout>
  );
}
