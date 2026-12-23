import { useEffect, useRef } from "react";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import type { ApiError } from "@/data-access-layer/api/errors";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { useDataSource, type DataSource } from "@/store/data-source-store";
import { TmdbSetupScreen } from "@/components/tmdb/TmdbSetupScreen";
import { StateLayout } from "./StateLayout";
import { TooManyRequestsScreen } from "./TooManyRequestsScreen";

function describe(
  error: ApiError | undefined,
  source: DataSource,
): { title: string; message: string } {
  if (!error) return { title: "Something went wrong", message: "We couldn't load this." };
  switch (true) {
    case error.status === 0:
      return {
        title: source === "server" ? "Can't reach the Cinq server" : "Can't reach TMDB",
        message:
          source === "server"
            ? "Check your connection, or skip the server and use TMDB directly."
            : "Check your connection and try again.",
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
 * and a missing or rejected TMDB key to the setup form.
 */
export function ErrorScreen({ error, onRetry }: { error: ApiError | undefined; onRetry?: () => void }) {
  const { user } = useAuthUser();
  const source = useDataSource((s) => s.source);
  const setSource = useDataSource((s) => s.setSource);
  useRetryOnSourceChange(onRetry);

  if (error?.code === "missing_key" || error?.code === "invalid_key") {
    return <TmdbSetupScreen embedded rejected={error.code === "invalid_key"} />;
  }
  if (error?.isRateLimited) {
    return (
      <TooManyRequestsScreen retryAfter={error.retryAfter} onRetry={onRetry} signedIn={source === "server" ? !!user : undefined} />
    );
  }
  const { title, message } = describe(error, source);
  const unreachable = error?.status === 0;
  return (
    <StateLayout
      icon={unreachable ? "cloud_off" : "close"}
      tone={unreachable ? "tertiary" : "error"}
      title={title}
      message={message}
    >
      {unreachable && source === "server" ? (
        <ActionButton label="Use TMDB" onPress={() => setSource("device")} variant="outlined" />
      ) : null}
      {onRetry ? <ActionButton label="Retry" onPress={onRetry} variant="filled" /> : null}
    </StateLayout>
  );
}
