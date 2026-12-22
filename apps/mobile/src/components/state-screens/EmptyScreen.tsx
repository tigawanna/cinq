import { ActionButton } from "@/components/shared/ui/ActionButton";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { StateLayout } from "./StateLayout";

export function EmptyScreen({
  title = "Nothing on my end",
  message = "No titles match right now.",
  hint,
  icon = "movie",
  actionLabel,
  onAction,
}: {
  title?: string;
  message?: string;
  hint?: string;
  icon?: AppIconName;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <StateLayout icon={icon} title={title} message={message} hint={hint} tone="tertiary">
      {actionLabel && onAction ? (
        <ActionButton label={actionLabel} onPress={onAction} variant="tonal" />
      ) : null}
    </StateLayout>
  );
}
