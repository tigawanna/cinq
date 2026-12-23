import type { UseMutationResult } from "@tanstack/react-query";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import type { ActionButtonProps } from "@/components/shared/ui/ActionButton.types";

interface MutationButtonProps extends ActionButtonProps {
  mutation: Pick<UseMutationResult<unknown, unknown, never>, "isPending">;
  /** Replaces the label while the mutation runs. */
  pendingLabel: string;
}

/** An ActionButton that is disabled while its mutation runs. */
export function MutationButton({
  mutation,
  pendingLabel,
  label,
  disabled,
  ...props
}: MutationButtonProps) {
  return (
    <ActionButton
      {...props}
      label={mutation.isPending ? pendingLabel : label}
      disabled={disabled || mutation.isPending}
    />
  );
}
