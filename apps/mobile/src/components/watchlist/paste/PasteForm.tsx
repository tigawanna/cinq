import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Keyboard, KeyboardAvoidingView, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { BouncyRow } from "@/components/shared/ui/BouncyRow";
import { RNChip } from "@/components/shared/ui/RNChip";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import { createWatchlistMutation, useWatchlists } from "@/data-access-layer/library/watchlist-queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { t } from "@/locales/text";
import { usePastedList } from "@/store/pasted-list-store";
import { countTitles } from "../list-view-options";
import { ListNameDialog } from "../ListNameDialog";
import { aiPrompt, needsSplitting, parsePastedList } from "./pasted-lines";
import { PasteTopBar } from "./PasteTopBar";

const EXAMPLE = "Dune (2021)\nSpirited Away\nBreaking Bad: TV";

/** The first step: the text, and the list that its titles go to. */
export function PasteForm({ listId }: { listId?: string }) {
  const { colors } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  const db = useLibraryDb();
  const lists = useWatchlists();
  const { mutateAsync: create } = useMutation(createWatchlistMutation(db));
  const start = usePastedList((s) => s.start);
  const [text, setText] = useState(() => usePastedList.getState().draft);
  const [chosen, setChosen] = useState(() => usePastedList.getState().listId || listId);
  const [naming, setNaming] = useState(false);
  const target = lists.find((list) => list.id === chosen) ?? lists[0];
  const lines = parsePastedList(text);
  const isSplit = !needsSplitting(text);

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.flex}>
      <PasteTopBar title={t("paste.pasteYourList")} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[contentWidth.rows, styles.content]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>{t("paste.howTo")}</Text>
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          placeholder={EXAMPLE}
          placeholderTextColor={colors.onSurfaceVariant}
          accessibilityLabel={t("paste.inputLabel")}
          autoCorrect={false}
          textAlignVertical="top"
          style={[styles.input, { color: colors.onSurface, backgroundColor: colors.surfaceContainerHigh }]}
        />

        <View
          style={[styles.help, { backgroundColor: isSplit ? colors.surfaceContainerLow : colors.secondaryContainer }]}
        >
          <Text style={[styles.helpTitle, { color: isSplit ? colors.onSurface : colors.onSecondaryContainer }]}>
            {isSplit ? t("paste.tidyTitle") : t("paste.severalTitles")}
          </Text>
          <Text style={[styles.helpText, { color: isSplit ? colors.onSurfaceVariant : colors.onSecondaryContainer }]}>
            {t("paste.tidyHint")}
          </Text>
          <View style={styles.helpAction}>
            <ActionButton
              label={t("paste.sendToAi")}
              variant="outlined"
              // Closing the share sheet isn't an error, and there is nothing to do about another one.
              onPress={() => void Share.share({ message: aiPrompt(text) }).catch(() => undefined)}
            />
          </View>
        </View>

        <View style={styles.lists}>
          <Text style={[styles.label, { color: colors.onSurfaceVariant }]}>{t("paste.addTo")}</Text>
          <BouncyRow style={styles.chipRow} contentContainerStyle={styles.chips}>
            {lists.map((list) => (
              <RNChip
                key={list.id}
                label={list.name}
                selected={list.id === target?.id}
                onPress={() => setChosen(list.id)}
              />
            ))}
            <RNChip label={t("paste.newList")} icon="add" selected={false} onPress={() => setNaming(true)} />
          </BouncyRow>
        </View>
      </ScrollView>

      <View style={[contentWidth.rows, styles.footer, { paddingBottom: bottom + 12 }]}>
        <Button
          mode="contained"
          disabled={lines.length === 0 || !target}
          onPress={() => {
            if (!target) return;
            Keyboard.dismiss();
            start(target.id, lines);
          }}
          style={styles.button}
          contentStyle={styles.buttonContent}
          labelStyle={styles.buttonLabel}
        >
          {lines.length === 0 ? t("paste.start") : t("paste.startWith", { titles: countTitles(lines.length) })}
        </Button>
      </View>

      {naming ? (
        <ListNameDialog
          title={t("common.newWatchlist")}
          submitLabel={t("common.create")}
          onSubmit={async (name) => setChosen((await create({ name })).id)}
          onDismiss={() => setNaming(false)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 16, gap: 16 },
  body: { fontSize: 15, lineHeight: 21 },
  // It scrolls inside, so that a long list doesn't push the rest away.
  input: { height: 220, borderRadius: 20, padding: 16, fontSize: 16, lineHeight: 24 },
  help: { borderRadius: 20, padding: 16, gap: 6 },
  helpTitle: { fontSize: 15, fontWeight: "700" },
  helpText: { fontSize: 14, lineHeight: 20 },
  helpAction: { alignItems: "flex-start", marginTop: 6 },
  lists: { gap: 10 },
  label: { fontSize: 13, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  // To the edges of the screen, past the padding.
  chipRow: { marginHorizontal: -20 },
  chips: { flexDirection: "row", gap: 8, paddingHorizontal: 20 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
  button: { borderRadius: 28 },
  buttonContent: { height: 56 },
  buttonLabel: { fontSize: 16, lineHeight: 22 },
});
