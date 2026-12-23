import { revalidateLogic } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { z } from "zod";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { isApiError } from "@/data-access-layer/api/errors";
import { verifyTmdbKey } from "@/data-access-layer/tmdb/sources";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { useAppForm } from "@/lib/tanstack/form";
import { useDataSource } from "@/store/data-source-store";
import { Divider, Row, Section, settingsStyles } from "./settings-ui";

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

function KeyForm() {
  const { colors } = useAppTheme();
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

  return (
    <View style={[settingsStyles.block, styles.form]}>
      <Text style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>
        Create a free one on TMDB, then paste the API key or the read access token here. It stays on
        this phone and is only sent to TMDB.
      </Text>
      <form.AppField name="key" listeners={{ onChange: () => save.reset() }}>
        {(field) => <field.PasswordField label="TMDB key" autoComplete="off" />}
      </form.AppField>
      {save.error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[settingsStyles.rowSubtitle, { color: colors.error }]}
        >
          {describeKeyError(save.error)}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <ActionButton
          label="Get a key"
          variant="text"
          onPress={() => void WebBrowser.openBrowserAsync(TMDB_KEY_PAGE)}
        />
        <form.AppForm>
          <form.SubmitButton label="Save key" />
        </form.AppForm>
      </View>
    </View>
  );
}

/** One row until tapped, so the form doesn't fill the screen. */
function AddKey() {
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      >
        <Row
          icon="key"
          title="Add your TMDB key"
          subtitle="Needed to load movies and shows without our server"
          trailing={
            <AppIcon
              name={open ? "expand_less" : "expand_more"}
              size={24}
              color={colors.onSurfaceVariant}
            />
          }
        />
      </Pressable>
      {open ? <KeyForm /> : null}
    </>
  );
}

/** On this device with the user's own TMDB key (default), or through the Cinq server. */
export function DataSourceSection() {
  const { colors } = useAppTheme();
  const { source, setSource, tmdbKey, setTmdbKey } = useDataSource();
  const useServer = source === "server";

  return (
    <Section title="Movie data">
      <Row
        icon="cloud"
        title="Use the Cinq server"
        subtitle={
          useServer
            ? "Searches and browsing go through our server. No key needed."
            : "Off: this phone gets movies and shows straight from TMDB."
        }
        trailing={
          <Switch
            accessibilityLabel="Use the Cinq server"
            value={useServer}
            onValueChange={(on) => setSource(on ? "server" : "device")}
            trackColor={{ false: colors.surfaceContainerHighest, true: colors.primary }}
            thumbColor={useServer ? colors.onPrimary : colors.outline}
          />
        }
      />
      {useServer ? null : (
        <>
          <Divider />
          {tmdbKey ? (
            <Row
              icon="key"
              title="Your TMDB key"
              subtitle={`Saved on this phone, ends in ${tmdbKey.slice(-4)}`}
              trailing={
                <ActionButton label="Remove" variant="text" onPress={() => void setTmdbKey(null)} />
              }
            />
          ) : (
            <AddKey />
          )}
        </>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  form: { paddingTop: 0 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
