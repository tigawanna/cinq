import { revalidateLogic } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { isApiError } from "@/data-access-layer/api/errors";
import { verifyTmdbKey } from "@/data-access-layer/tmdb/sources";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useAppForm } from "@/lib/tanstack/form";
import { useDataSource } from "@/store/data-source-store";

const TMDB_KEY_PAGE = "https://www.themoviedb.org/settings/api";

const keySchema = z.object({ key: z.string().trim().min(1, "Paste your key first") });

function describeKeyError(error: unknown): string {
  if (isApiError(error)) {
    if (error.code === "invalid_key") return "TMDB didn't accept this key. Check it and try again.";
    if (error.code === "network_error") return "Couldn't reach TMDB to check the key. Try again.";
    return error.message;
  }
  return "Couldn't save the key on this device.";
}

/** Checks a pasted key with TMDB, then saves it on the phone. */
export function useTmdbKeyForm() {
  const setTmdbKey = useDataSource((s) => s.setTmdbKey);
  const save = useMutation({
    mutationFn: async (key: string) => {
      await verifyTmdbKey(key);
      await setTmdbKey(key);
    },
  });
  const form = useAppForm({
    defaultValues: { key: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: keySchema },
    // A failed save is shown from the mutation, not as a form error: the form
    // won't submit again while it has errors, and "try again" has to work.
    onSubmit: ({ value }) => save.mutateAsync(value.key.trim()).catch(() => undefined),
  });

  return { form, save };
}

/** The field for the key, and what went wrong with it. */
export function TmdbKeyField({ form, save }: ReturnType<typeof useTmdbKeyForm>) {
  const { colors } = useAppTheme();
  return (
    <>
      <form.AppField name="key" listeners={{ onChange: () => save.reset() }}>
        {(field) => (
          <field.PasswordField
            label="TMDB key"
            autoComplete="off"
            returnKeyType="done"
            onSubmitEditing={() => void form.handleSubmit()}
          />
        )}
      </form.AppField>
      {save.error ? (
        <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.error }]}>
          {describeKeyError(save.error)}
        </Text>
      ) : null}
    </>
  );
}

/** Used by setup and Settings. */
export function TmdbKeyForm({ submitLabel }: { submitLabel: string }) {
  const { form, save } = useTmdbKeyForm();
  return (
    <View style={styles.form}>
      <TmdbKeyField form={form} save={save} />
      <form.AppForm>
        <form.SubmitButton label={submitLabel} />
      </form.AppForm>
    </View>
  );
}

/** Opens TMDB's API key page in an in-app browser tab. */
export function GetKeyButton({ label }: { label: string }) {
  return (
    <View style={styles.link}>
      <ActionButton
        label={label}
        variant="text"
        onPress={() => void WebBrowser.openBrowserAsync(TMDB_KEY_PAGE)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  error: { fontSize: 13, lineHeight: 18 },
  link: { alignItems: "center" },
});
