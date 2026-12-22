import { useEffect, useState } from "react";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { StateLayout } from "./StateLayout";

/**
 * 429 from the API. Counts down `retryAfter` (seconds, from the error body or
 * the Retry-After header) before the retry button unlocks.
 */
export function TooManyRequestsScreen({
  retryAfter,
  onRetry,
  signedIn,
}: {
  retryAfter?: number;
  onRetry?: () => void;
  /** Signed-in users get a higher limit; nudge signed-out users. */
  signedIn?: boolean;
}) {
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil(retryAfter ?? 0)));

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(() => setRemaining((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  return (
    <StateLayout
      icon="refresh"
      tone="tertiary"
      title="Whoa, slow down!"
      message="Too many requests. Let's take a breath and try again in a moment."
      hint={signedIn === false ? "Signed-in users get a higher limit." : undefined}
    >
      {onRetry ? (
        <ActionButton
          label={remaining > 0 ? `Try again in ${remaining}s` : "Try again"}
          onPress={onRetry}
          variant="outlined"
          disabled={remaining > 0}
        />
      ) : null}
    </StateLayout>
  );
}
