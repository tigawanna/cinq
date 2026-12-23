import { useMutation } from "@tanstack/react-query";
import { BackupError } from "@/data-access-layer/event-sourced/backup/format";
import { useEventSourcedDb } from "@/data-access-layer/event-sourced/provider";
import {
  exportWatchlistsMutation,
  importWatchlistsMutation,
} from "@/data-access-layer/event-sourced/watchlist-queries";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { Divider, Row, Section } from "./settings-ui";

const plural = (count: number) => `${count} title${count === 1 ? "" : "s"}`;

function describeError(error: Error, task: string) {
  return error instanceof BackupError ? error.message : `The ${task} didn't work. Try again.`;
}

function describeImport({ lists, added, skipped }: { lists: number; added: number; skipped: number }) {
  if (added === 0 && lists > 0) return `Added ${lists} list${lists === 1 ? "" : "s"}.`;
  if (added === 0) return "Nothing new: those titles are already saved.";
  return `Added ${plural(added)}.${skipped > 0 ? ` ${plural(skipped)} already saved.` : ""}`;
}

/** Moves the lists between phones, or to Drive, as a file. No account needed. */
export function BackupSection() {
  const db = useEventSourcedDb();
  const exporting = useMutation(exportWatchlistsMutation(db));
  const importing = useMutation(importWatchlistsMutation(db));

  let exportText = "Save a copy to Google Drive, Files or anywhere else.";
  if (exporting.error) exportText = describeError(exporting.error, "export");

  let importText = "Add lists and titles from an exported file. Nothing is removed.";
  if (importing.error) importText = describeError(importing.error, "import");
  else if (importing.data) importText = describeImport(importing.data);

  return (
    <Section title="Your lists">
      <Row
        icon="upload"
        title="Export"
        subtitle={exportText}
        trailing={
          <MutationButton
            mutation={exporting}
            label="Export"
            pendingLabel="Exporting…"
            variant="tonal"
            disabled={importing.isPending}
            onPress={() => exporting.mutate()}
          />
        }
      />
      <Divider />
      <Row
        icon="download"
        title="Import"
        subtitle={importText}
        trailing={
          <MutationButton
            mutation={importing}
            label="Import"
            pendingLabel="Importing…"
            variant="tonal"
            disabled={exporting.isPending}
            onPress={() => importing.mutate()}
          />
        }
      />
    </Section>
  );
}
