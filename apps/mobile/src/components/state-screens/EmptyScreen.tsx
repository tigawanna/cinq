import { ActionButton } from "@/components/shared/ui/ActionButton";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { StateLayout, type StateLayoutProps } from "./StateLayout";

export function EmptyScreen({
  title = "Nothing here",
  message = "No titles match right now.",
  hint,
  icon = "movie",
  tone = "missing",
  actionLabel,
  onAction,
}: {
  title?: string;
  message?: string;
  hint?: string;
  icon?: AppIconName;
  tone?: StateLayoutProps["tone"];
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <StateLayout icon={icon} title={title} message={message} hint={hint} tone={tone}>
      {actionLabel && onAction ? (
        <ActionButton label={actionLabel} onPress={onAction} variant="filled" />
      ) : null}
    </StateLayout>
  );
}
