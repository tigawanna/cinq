import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { BackupError } from "@/data-access-layer/library/backup/format";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import { isEmptyPlan, type TraktPlan } from "@/data-access-layer/library/trakt/import";
import { importTraktMutation, pickTraktExportMutation } from "@/data-access-layer/library/trakt/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { Row } from "./settings-ui";

const count = (number: number, one: string, many = `${one}s`) =>
  `${number.toLocaleString()} ${number === 1 ? one : many}`;

/** Brings lists and what was watched over from Trakt, from the file people can download there. */
export function TraktImport() {
  const db = useLibraryDb();
  const [progress, setProgress] = useState(0);
  const [plan, setPlan] = useState<TraktPlan | null>(null);
  const picking = useMutation({
    ...pickTraktExportMutation(db),
    onSuccess: (found) => {
      if (found && !isEmptyPlan(found)) setPlan(found);
    },
  });
  const adding = useMutation(importTraktMutation(db, setProgress));

  let text = "On trakt.tv, export your data in Settings, under Data. Then choose the ZIP file here.";
  if (adding.isPending) text = `Adding… ${Math.floor(progress * 100)}%`;
  else if (picking.error instanceof BackupError) text = picking.error.message;
  else if (picking.error) text = "Couldn't read this file. Try again.";
  else if (adding.error) text = "It stopped halfway. Import the same file again to add the rest.";
  else if (adding.isSuccess) text = "Added. Posters and dates come in while Cinq is open.";
  else if (picking.data && isEmptyPlan(picking.data)) text = "Nothing new: Cinq already has all of it.";

  return (
    <>
      <Row
        icon="download"
        title="Import from Trakt"
        subtitle={text}
        trailing={
          <MutationButton
            mutation={adding.isPending ? adding : picking}
            label="Choose file"
            pendingLabel={adding.isPending ? "Adding…" : "Reading…"}
            variant="tonal"
            onPress={() => {
              adding.reset();
              setProgress(0);
              picking.mutate();
            }}
          />
        }
      />
      {plan ? (
        <PlanDialog
          plan={plan}
          onDismiss={() => setPlan(null)}
          onConfirm={() => {
            setPlan(null);
            adding.mutate(plan);
          }}
        />
      ) : null}
    </>
  );
}

function PlanDialog({ plan, onDismiss, onConfirm }: { plan: TraktPlan; onDismiss: () => void; onConfirm: () => void }) {
  const { colors } = useAppTheme();
  const { lists, items, watched_episodes, watched_movies } = plan.data;
  const line = [styles.line, { color: colors.onSurface }];
  const note = [styles.note, { color: colors.onSurfaceVariant }];
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={[styles.dialog, { backgroundColor: colors.surfaceContainerHigh }]}>
        <Dialog.Title>Add this from Trakt?</Dialog.Title>
        <Dialog.ScrollArea style={styles.content}>
          {lists.map((list) => (
            <Text key={list.id} style={line}>
              {list.name}: {count(items.filter((item) => item.list_id === list.id).length, "title")}
            </Text>
          ))}
          {watched_episodes.length > 0 ? (
            <Text style={line}>{count(watched_episodes.length, "watched episode")}</Text>
          ) : null}
          {watched_movies.length > 0 ? <Text style={line}>{count(watched_movies.length, "watched movie")}</Text> : null}
          <Text style={note}>
            Nothing in Cinq is changed or removed. Your Trakt ratings aren&apos;t imported yet, so keep the file.
          </Text>
          {plan.skipped > 0 ? (
            <Text style={note}>
              {count(plan.skipped, "entry", "entries")} can&apos;t be added, mostly because TMDB doesn&apos;t have the title.
            </Text>
          ) : null}
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Cancel</Button>
          <Button onPress={onConfirm}>Add</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: "80%" },
  content: { gap: 8, paddingVertical: 16 },
  line: { fontSize: 15, lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 18 },
});
