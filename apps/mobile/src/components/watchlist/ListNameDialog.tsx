import { revalidateLogic } from "@tanstack/react-form";
import { useState } from "react";
import { Keyboard, StyleSheet, Text } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { AppDialog, useAboveKeyboard } from "@/components/shared/ui/AppDialog";
import { z } from "zod";
import { MAX_LIST_NAME } from "@/data-access-layer/library/lists";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useAppForm } from "@/lib/tanstack/form";
import { t } from "@/locales/text";

const nameSchema = (missing: string) => z.object({ name: z.string().trim().min(1, missing).max(MAX_LIST_NAME) });

/** Asks for the name of a list, or of yourself. Closes itself once that is saved. */
export function ListNameDialog({
  title,
  hint,
  submitLabel,
  initialName = "",
  missing = t("lists.giveTheListAName"),
  failure = t("lists.couldntSave"),
  onSubmit,
  onDismiss,
}: {
  title: string;
  hint?: string;
  submitLabel: string;
  initialName?: string;
  /** Under the field when it is empty. */
  missing?: string;
  /** When `onSubmit` fails. */
  failure?: string;
  onSubmit: (name: string) => Promise<unknown>;
  onDismiss: () => void;
}) {
  // Blur first: if the focused input is just removed, Android focuses the next
  // one on the screen behind and the keyboard comes back.
  const close = () => {
    Keyboard.dismiss();
    onDismiss();
  };
  const { colors } = useAppTheme();
  const aboveKeyboard = useAboveKeyboard();
  const [failed, setFailed] = useState(false);
  const form = useAppForm({
    defaultValues: { name: initialName },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: nameSchema(missing) },
    onSubmit: async ({ value }) => {
      setFailed(false);
      try {
        await onSubmit(value.name.trim());
        close();
      } catch {
        setFailed(true);
      }
    },
  });

  return (
    <Portal>
      <AppDialog visible onDismiss={close} style={[aboveKeyboard, { backgroundColor: colors.surfaceContainerHigh }]}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Content>
          {hint ? <Text style={[styles.hint, { color: colors.onSurfaceVariant }]}>{hint}</Text> : null}
          <form.AppField name="name">
            {(field) => (
              <field.TextField
                label={t("lists.name")}
                autoFocus
                maxLength={MAX_LIST_NAME}
                autoCapitalize="sentences"
                returnKeyType="done"
                // Enter must not blur either, for the same reason as in `close`.
                submitBehavior="submit"
                onSubmitEditing={() => void form.handleSubmit()}
              />
            )}
          </form.AppField>
          {failed ? (
            <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.error }]}>
              {failure}
            </Text>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={close}>{t("common.cancel")}</Button>
          <form.AppForm>
            <form.SubmitButton label={submitLabel} />
          </form.AppForm>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  error: { fontSize: 13, marginTop: 8 },
});
