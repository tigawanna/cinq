import { useEffect, useState } from "react";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { t } from "@/locales/text";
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
      title={t("errors.whoaSlowDown")}
      message={t("errors.tooManyRequestsHint")}
      hint={signedIn === false ? t("errors.signedInLimit") : undefined}
    >
      {onRetry ? (
        <ActionButton
          label={remaining > 0 ? t("errors.tryAgainIn", { seconds: remaining }) : t("common.tryAgain")}
          onPress={onRetry}
          variant="outlined"
          disabled={remaining > 0}
        />
      ) : null}
    </StateLayout>
  );
}
