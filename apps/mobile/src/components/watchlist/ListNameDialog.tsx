import { revalidateLogic } from "@tanstack/react-form";
import { useState } from "react";
import { Keyboard, StyleSheet, Text } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { z } from "zod";
import { MAX_LIST_NAME } from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useAppForm } from "@/lib/tanstack/form";

const nameSchema = z.object({ name: z.string().trim().min(1, "Give the list a name").max(MAX_LIST_NAME) });

/** Asks for a list's name, to create or rename it. Closes itself once that is saved. */
export function ListNameDialog({
  title,
  submitLabel,
  initialName = "",
  onSubmit,
  onDismiss,
}: {
  title: string;
  submitLabel: string;
  initialName?: string;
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
  const [failed, setFailed] = useState(false);
  const form = useAppForm({
    defaultValues: { name: initialName },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: nameSchema },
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
      <Dialog visible onDismiss={close} style={[styles.dialog, { backgroundColor: colors.surfaceContainerHigh }]}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Content>
          <form.AppField name="name">
            {(field) => (
              <field.TextField
                label="Name"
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
              Couldn&apos;t save the list. Try again.
            </Text>
          ) : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={close}>Cancel</Button>
          <form.AppForm>
            <form.SubmitButton label={submitLabel} />
          </form.AppForm>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  // Sits above the middle, so the keyboard doesn't cover the buttons.
  dialog: { marginBottom: 240 },
  error: { fontSize: 13, marginTop: 8 },
});
