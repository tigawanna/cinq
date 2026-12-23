import { useState } from "react";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { exportWatchlist, importWatchlist } from "@/data-access-layer/watchlist/backup";
import { BackupError } from "@/data-access-layer/watchlist/backup-format";
import { Divider, Row, Section } from "./settings-ui";

type Task = "export" | "import";

const plural = (count: number) => `${count} title${count === 1 ? "" : "s"}`;

async function runImport(): Promise<string | null> {
  const result = await importWatchlist();
  if (!result) return null;
  if (result.added === 0) return "Nothing new: those titles are already saved.";
  const skipped = result.skipped > 0 ? ` ${plural(result.skipped)} already saved.` : "";
  return `Added ${plural(result.added)}.${skipped}`;
}

/** Moves the watchlist between phones, or to Drive, as a file. No account needed. */
export function BackupSection() {
  const [busy, setBusy] = useState<Task | null>(null);
  const [message, setMessage] = useState<{ task: Task; text: string } | null>(null);

  const run = async (task: Task) => {
    setBusy(task);
    setMessage(null);
    try {
      const text = task === "import" ? await runImport() : await exportWatchlist().then(() => null);
      if (text) setMessage({ task, text });
    } catch (error) {
      const text = error instanceof BackupError ? error.message : `The ${task} didn't work. Try again.`;
      setMessage({ task, text });
    } finally {
      setBusy(null);
    }
  };

  const subtitle = (task: Task, idle: string) => (message?.task === task ? message.text : idle);

  return (
    <Section title="Watchlist">
      <Row
        icon="upload"
        title="Export"
        subtitle={subtitle("export", "Save a copy to Google Drive, Files or anywhere else.")}
        trailing={
          <ActionButton
            label={busy === "export" ? "Exporting…" : "Export"}
            variant="tonal"
            disabled={busy !== null}
            onPress={() => void run("export")}
          />
        }
      />
      <Divider />
      <Row
        icon="download"
        title="Import"
        subtitle={subtitle("import", "Add titles from an exported file. Nothing is removed.")}
        trailing={
          <ActionButton
            label={busy === "import" ? "Importing…" : "Import"}
            variant="tonal"
            disabled={busy !== null}
            onPress={() => void run("import")}
          />
        }
      />
    </Section>
  );
}
