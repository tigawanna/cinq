import { useMutation, usePrefetchInfiniteQuery } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, StyleSheet, View } from "react-native";
import { Button, Snackbar } from "react-native-paper";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProgressBar } from "@/components/progress/ProgressBar";
import { BottomRoom } from "@/components/shared/ui/BottomRoom";
import { OverflowMenu } from "@/components/shared/ui/OverflowMenu";
import { tabEntering } from "@/components/shared/ui/tab-transition";
import { UndoBar, type Undoable } from "@/components/shared/ui/UndoBar";
import { toWatchlistItem, type WatchlistSummary } from "@/data-access-layer/library/lists";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import {
  restoreToListMutation,
  toggleInListMutation,
  useWatchlists,
} from "@/data-access-layer/library/watchlist-queries";
import { contentWidth } from "@/hooks/use-window-size";
import { t } from "@/locales/text";
import { usePastedList } from "@/store/pasted-list-store";
import { getDisplayTitle, type MediaLike } from "@/types/unified-media";
import { AllMatched } from "./AllMatched";
import { lineSearchOptions, MatchLine } from "./MatchLine";
import type { PastedLine } from "./pasted-lines";
import { PasteTopBar } from "./PasteTopBar";

const FOOTER = 64;
/** The next line slides in under your finger: the second tap of a double tap must not pick from it. */
const SETTLE_MS = 400;

/** The second step: line by line, tap the title it is. The next one slides in. */
export function MatchLines() {
  const { listId, lines, index, movedBack, settle, goBack, reopen, editRest } = usePastedList();
  const lists = useWatchlists();
  const { bottom } = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const db = useLibraryDb();
  // Adds it only if it isn't there, where a toggle would take it out.
  const add = useMutation(restoreToListMutation(db));
  const { mutate: toggle } = useMutation(toggleInListMutation(db));
  const [last, setLast] = useState<Undoable | null>(null);
  const movedAt = useRef(0);

  // The list can be deleted between two sittings.
  const list = lists.find((other) => other.id === listId) ?? lists[0];
  const line = lines[index];
  const next = lines[index + 1];

  const move = (go: () => void, undoable: Undoable | null) => {
    movedAt.current = Date.now();
    Keyboard.dismiss();
    go();
    setLast(undoable);
  };

  const pick = (to: WatchlistSummary, media: MediaLike, isSaved: boolean) => {
    if (add.isPending || Date.now() - movedAt.current < SETTLE_MS) return;
    const title = getDisplayTitle(media);
    void Haptics.selectionAsync();
    // Back at a line that was matched: a tick can be taken away, to correct a wrong pick.
    if (isSaved && line?.outcome === "added") {
      toggle({ media, listId: to.id });
      reopen(index);
      return;
    }
    if (isSaved) {
      move(() => settle("added"), { label: t("paste.wasAlreadyIn", { title, list: to.name }), undo: () => reopen(index) });
      return;
    }
    add.mutate(toWatchlistItem(media, to.id), {
      onSuccess: () =>
        move(() => settle("added"), {
          label: t("paste.added", { title }),
          undo: () => {
            toggle({ media, listId: to.id });
            reopen(index);
          },
        }),
    });
  };

  if (!list) return null;
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.flex}>
      <PasteTopBar
        title={t("paste.addToList", { list: list.name })}
        facts={line ? t("paste.lineOf", { line: index + 1, total: lines.length }) : undefined}
      >
        {line ? (
          <OverflowMenu
            label={t("paste.pastedListOptions")}
            items={[{ label: t("paste.editWhatsLeft"), icon: "edit", onPress: editRest }]}
          />
        ) : null}
      </PasteTopBar>
      <View style={[contentWidth.rows, styles.progress]}>
        <ProgressBar value={index} total={lines.length} />
      </View>

      {next ? <LoadAhead key={`${next.type}/${next.title}`} line={next} /> : null}
      {line ? (
        <>
          <Animated.View key={index} entering={tabEntering(!movedBack, reduceMotion)} style={styles.flex}>
            <MatchLine line={line} listId={list.id} onPick={(media, isSaved) => pick(list, media, isSaved)} />
          </Animated.View>
          <View style={[contentWidth.rows, styles.footer]}>
            <Button disabled={index === 0} onPress={() => move(goBack, null)}>
              {t("paste.previous")}
            </Button>
            <Button mode="contained-tonal" onPress={() => move(() => settle("skipped"), null)}>
              {line.outcome === "added" ? t("common.next") : t("paste.skip")}
            </Button>
          </View>
          <BottomRoom />
        </>
      ) : (
        <AllMatched list={list} />
      )}

      <UndoBar last={last} bottom={bottom + FOOTER} onDismiss={() => setLast(null)} />
      <Snackbar visible={add.isError} onDismiss={add.reset} wrapperStyle={{ bottom: bottom + FOOTER }}>
        {t("paste.couldntAddItTryAgain")}
      </Snackbar>
    </KeyboardAvoidingView>
  );
}

function LoadAhead({ line }: { line: PastedLine }) {
  usePrefetchInfiniteQuery(lineSearchOptions(line.title, line.type));
  return null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  progress: { paddingHorizontal: 20 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, minHeight: FOOTER },
});
