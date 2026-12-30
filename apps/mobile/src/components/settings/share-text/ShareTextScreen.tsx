import { useDebouncer } from "@tanstack/react-pacer/debouncer";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { RNChip } from "@/components/shared/ui/RNChip";
import {
  DEFAULT_SHARE_TEXT,
  fillShareText,
  insertPart,
  SHARE_PARTS,
  type SharePart,
} from "@/components/tmdb/share/share-text";
import { useSettings } from "@/data-access-layer/library/provider";
import { useChangeSettings } from "@/data-access-layer/library/settings/queries";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { t } from "@/locales/text";

const PART_LABELS: Record<SharePart, string> = {
  title: t("share.title"),
  year: t("share.year"),
  description: t("share.description"),
};

const EXAMPLE = {
  title: t("share.exampleTitle"),
  year: "2004",
  description:
    t("share.exampleDescription"),
};

const MAX_LENGTH = 280;

/** The text that goes with a shared picture, opened from Settings. Saves itself while you type. */
export function ShareTextScreen() {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  const saved = useSettings().shareText ?? DEFAULT_SHARE_TEXT;
  const change = useChangeSettings();
  const [text, setText] = useState(saved);
  const cursor = useRef({ start: saved.length, end: saved.length });
  /** Only right after a part was put in. The rest of the time the cursor is the keyboard's. */
  const [moveCursorTo, setMoveCursorTo] = useState<number>();
  const save = useDebouncer(
    // Cinq's own text isn't stored, so that a better one in a later version reaches you.
    (next: string) => change({ shareText: next.trim() === DEFAULT_SHARE_TEXT ? null : next.trim() }),
    { wait: 500, onUnmount: (debouncer) => debouncer.flush() },
  );

  const write = (next: string) => {
    setText(next);
    save.maybeExecute(next);
  };
  const insert = (part: SharePart) => {
    const next = insertPart(text, cursor.current, part);
    cursor.current = { start: next.cursor, end: next.cursor };
    setMoveCursorTo(next.cursor);
    write(next.text);
  };
  const example = fillShareText(text, EXAMPLE);

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={[styles.topBar, { paddingTop: top }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
          style={styles.back}
        >
          <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
          {t("share.shareText")}
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={[contentWidth.rows, styles.content, { paddingBottom: bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>
          {t("share.settingHint")}
        </Text>
        <TextInput
          value={text}
          onChangeText={write}
          selection={moveCursorTo === undefined ? undefined : { start: moveCursorTo, end: moveCursorTo }}
          onSelectionChange={({ nativeEvent }) => {
            cursor.current = nativeEvent.selection;
            setMoveCursorTo(undefined);
          }}
          multiline
          maxLength={MAX_LENGTH}
          placeholder={t("share.onlyThePicture")}
          placeholderTextColor={colors.onSurfaceVariant}
          accessibilityLabel={t("share.shareText")}
          textAlignVertical="top"
          style={[styles.input, { color: colors.onSurface, backgroundColor: colors.surfaceContainerHigh }]}
        />

        <View style={styles.group}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant }]}>{t("share.insert")}</Text>
          <View style={styles.chips}>
            {SHARE_PARTS.map((part) => (
              <RNChip key={part} label={PART_LABELS[part]} icon="add" selected={false} onPress={() => insert(part)} />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant }]}>{t("share.example")}</Text>
          <Text
            style={[
              styles.example,
              { color: example ? colors.onSurface : colors.onSurfaceVariant, backgroundColor: colors.surfaceContainerLow },
            ]}
          >
            {example || t("share.onlyThePicture")}
          </Text>
          <Text style={[styles.hint, { color: colors.onSurfaceVariant }]}>
            {t("share.partsHint")}
          </Text>
        </View>

        {text === DEFAULT_SHARE_TEXT ? null : (
          <Button mode="text" onPress={() => write(DEFAULT_SHARE_TEXT)} style={styles.reset}>
            {t("share.goBackToCinqsText")}
          </Button>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingBottom: 8 },
  back: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "700" },
  content: { paddingHorizontal: 20, paddingTop: 4, gap: 20 },
  body: { fontSize: 15, lineHeight: 21 },
  input: { minHeight: 112, borderRadius: 20, padding: 16, fontSize: 16, lineHeight: 24 },
  group: { gap: 10 },
  label: { fontSize: 13, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  hint: { fontSize: 13, lineHeight: 18 },
  example: { borderRadius: 20, overflow: "hidden", padding: 16, fontSize: 15, lineHeight: 22 },
  reset: { alignSelf: "flex-start" },
});
