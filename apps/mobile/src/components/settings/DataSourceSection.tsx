import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { GetKeyButton, TmdbKeyForm } from "@/components/tmdb/TmdbKeyForm";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { hasCinqServer } from "@/lib/env/client-env";
import { t } from "@/locales/text";
import { useDataSource } from "@/store/data-source-store";
import { Divider, Row, Section, settingsStyles } from "./settings-ui";

function KeyForm() {
  const { colors } = useAppTheme();
  return (
    <View style={[settingsStyles.block, styles.form]}>
      <Text style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>
        {t("tmdbKey.addKeyHint")}
      </Text>
      <TmdbKeyForm submitLabel={t("tmdbKey.saveKey")} />
      <GetKeyButton label={t("tmdbKey.getAFreeKey")} />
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
          title={t("tmdbKey.addYourTmdbKey")}
          subtitle={t("tmdbKey.addKeySubtitle")}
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
    <Section title={t("tmdbKey.movieData")}>
      {hasCinqServer ? (
        <>
          <Row
            icon="cloud"
            title={t("tmdbKey.useTheCinqServer")}
            subtitle={
              useServer
                ? t("tmdbKey.serverOnHint")
                : t("tmdbKey.serverOffHint")
            }
            trailing={
              <Switch
                accessibilityLabel={t("tmdbKey.useTheCinqServer")}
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
          title={t("tmdbKey.yourTmdbKey")}
          subtitle={t("tmdbKey.savedEndsIn", { end: tmdbKey.slice(-4) })}
          trailing={<ActionButton label={t("common.remove")} variant="text" onPress={() => void setTmdbKey(null)} />}
        />
      ) : null}
      {!useServer && !tmdbKey ? <AddKey /> : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  form: { paddingTop: 0 },
});
