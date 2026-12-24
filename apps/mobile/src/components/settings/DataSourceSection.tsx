import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { GetKeyButton, TmdbKeyForm } from "@/components/tmdb/TmdbKeyForm";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { hasCinqServer } from "@/lib/env/client-env";
import { useDataSource } from "@/store/data-source-store";
import { Divider, Row, Section, settingsStyles } from "./settings-ui";

function KeyForm() {
  const { colors } = useAppTheme();
  return (
    <View style={[settingsStyles.block, styles.form]}>
      <Text style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>
        Create a free one on TMDB, then paste the API key or the read access token here. It stays on
        this phone and is only sent to TMDB.
      </Text>
      <TmdbKeyForm submitLabel="Save key" />
      <GetKeyButton label="Get a free key" />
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

/** On this device with the user's own TMDB key (default), or through the Cinq server if this build knows one. */
export function DataSourceSection() {
  const { colors } = useAppTheme();
  const { source, setSource, tmdbKey, setTmdbKey } = useDataSource();
  const useServer = source === "server";

  return (
    <Section title="Movie data">
      {hasCinqServer ? (
        <>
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
          {useServer ? null : <Divider />}
        </>
      ) : null}
      {!useServer && tmdbKey ? (
        <Row
          icon="key"
          title="Your TMDB key"
          subtitle={`Saved on this phone, ends in ${tmdbKey.slice(-4)}`}
          trailing={<ActionButton label="Remove" variant="text" onPress={() => void setTmdbKey(null)} />}
        />
      ) : null}
      {!useServer && !tmdbKey ? <AddKey /> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  form: { paddingTop: 0 },
});
