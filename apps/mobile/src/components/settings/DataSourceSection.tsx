import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { isApiError } from "@/data-access-layer/api/errors";
import { verifyTmdbKey } from "@/data-access-layer/tmdb/sources";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { useDataSource } from "@/store/data-source-store";
import { Divider, Row, Section, settingsStyles } from "./settings-ui";

const TMDB_KEY_PAGE = "https://www.themoviedb.org/settings/api";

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
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = draft.trim();

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await verifyTmdbKey(key);
      await setTmdbKey(key);
    } catch (err) {
      setError(describeKeyError(err));
      setSaving(false);
    }
  };

  return (
    <View style={[settingsStyles.block, styles.form]}>
      <Text style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>
        Create a free one on TMDB, then paste the API key or the read access token here. It stays on
        this phone and is only sent to TMDB.
      </Text>
      <TextInput
        value={draft}
        onChangeText={(text) => {
          setDraft(text);
          setError(null);
        }}
        editable={!saving}
        placeholder="Paste your key"
        placeholderTextColor={colors.onSurfaceVariant}
        accessibilityLabel="TMDB key"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        secureTextEntry
        style={[
          styles.input,
          {
            color: colors.onSurface,
            backgroundColor: colors.surfaceContainerHighest,
            borderColor: error ? colors.error : colors.outlineVariant,
          },
        ]}
      />
      {error ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[settingsStyles.rowSubtitle, { color: colors.error }]}
        >
          {error}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <ActionButton
          label="Get a key"
          variant="text"
          onPress={() => void WebBrowser.openBrowserAsync(TMDB_KEY_PAGE)}
        />
        <ActionButton
          label={saving ? "Checking…" : "Save key"}
          variant="filled"
          disabled={!key || saving}
          onPress={() => void save()}
        />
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
  input: { height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});
