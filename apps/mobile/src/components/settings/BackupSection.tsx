import { useMutation } from "@tanstack/react-query";
import { BackupError } from "@/data-access-layer/library/backup/format";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import {
  exportWatchlistsMutation,
  importWatchlistsMutation,
} from "@/data-access-layer/library/watchlist-queries";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { Divider, Row, Section } from "./settings-ui";
import { TraktImport } from "./TraktImport";

const plural = (count: number) => `${count} title${count === 1 ? "" : "s"}`;

function describeError(error: Error, task: string) {
  return error instanceof BackupError ? error.message : `The ${task} didn't work. Try again.`;
}

function describeImport(result: { lists: number; added: number; skipped: number; watched: number }) {
  const { lists, added, skipped, watched } = result;
  const parts: string[] = [];
  if (added > 0) parts.push(`Added ${plural(added)}.`);
  else if (lists > 0) parts.push(`Added ${lists} list${lists === 1 ? "" : "s"}.`);
  if (watched > 0) parts.push(`${watched} marked as watched.`);
  if (parts.length === 0) return "Nothing new: all of it is already on this phone.";
  if (added > 0 && skipped > 0) parts.push(`${plural(skipped)} already saved.`);
  return parts.join(" ");
}

/** Moves the lists between phones, or to Drive, as a file. No account needed. */
export function BackupSection() {
  const db = useLibraryDb();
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
      <Divider />
      <TraktImport />
    </Section>
  );
}
