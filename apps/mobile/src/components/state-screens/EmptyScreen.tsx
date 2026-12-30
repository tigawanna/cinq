import type { ReactNode } from "react";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { t } from "@/locales/text";
import { StateLayout, type StateLayoutProps } from "./StateLayout";

export function EmptyScreen({
  title = t("errors.nothingHere"),
  message = t("errors.noTitlesMatchRightNow"),
  hint,
  icon = "movie",
  tone = "missing",
  actionLabel,
  onAction,
  children,
}: {
  title?: string;
  message?: string;
  hint?: string;
  icon?: AppIconName;
  tone?: StateLayoutProps["tone"];
  actionLabel?: string;
  onAction?: () => void;
  /** More buttons, after the action. */
  children?: ReactNode;
}) {
  return (
    <StateLayout icon={icon} title={title} message={message} hint={hint} tone={tone}>
      {actionLabel && onAction ? (
        <ActionButton label={actionLabel} onPress={onAction} variant="filled" />
      ) : null}
      {children}
    </StateLayout>
  );
}
