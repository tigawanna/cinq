import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Pressable } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { BackupError } from "@/data-access-layer/library/backup/format";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import {
  exportWatchlistsMutation,
  importWatchlistsMutation,
} from "@/data-access-layer/library/watchlist-queries";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { t } from "@/locales/text";
import { useLinesLeft } from "@/store/pasted-list-store";
import { useTrakt } from "@/store/trakt-store";
import { Divider, Row, Section } from "./settings-ui";

/** What went wrong, in words for the user. */
const describeError = (error: Error, other: string) => (error instanceof BackupError ? error.message : other);

function describeImport(result: { lists: number; added: number; skipped: number; watched: number }) {
  const { lists, added, skipped, watched } = result;
  const parts: string[] = [];
  if (added > 0) parts.push(t("backup.addedTitles", { count: added }));
  else if (lists > 0) parts.push(t("backup.addedLists", { count: lists }));
  if (watched > 0) parts.push(t("backup.markedWatched", { number: watched }));
  if (parts.length === 0) return t("backup.nothingNew");
  if (added > 0 && skipped > 0) parts.push(t("backup.alreadySaved", { count: skipped }));
  return parts.join(" ");
}

function describeTrakt(isConnected: boolean, isInSync: boolean) {
  if (isInSync) return t("backup.inSyncWithYourAccount");
  return isConnected ? t("backup.connected") : t("backup.traktHint");
}

/** Moves the lists between phones, or to Drive, as a file. No account needed. */
export function BackupSection() {
  const db = useLibraryDb();
  const router = useRouter();
  const { colors } = useAppTheme();
  const { isConnected, isInSync } = useTrakt();
  const linesLeft = useLinesLeft();
  const exporting = useMutation(exportWatchlistsMutation(db));
  const importing = useMutation(importWatchlistsMutation(db));

  let exportText = t("backup.exportHint");
  if (exporting.error) exportText = describeError(exporting.error, t("backup.exportFailed"));

  let importText = t("backup.importHint");
  if (importing.error) importText = describeError(importing.error, t("backup.importFailed"));
  else if (importing.data) importText = describeImport(importing.data);

  return (
    <Section title={t("backup.yourLists")}>
      <Row
        icon="upload"
        title={t("backup.export")}
        subtitle={exportText}
        trailing={
          <MutationButton
            mutation={exporting}
            label={t("backup.export")}
            pendingLabel={t("backup.exporting")}
            variant="tonal"
            disabled={importing.isPending}
            onPress={() => exporting.mutate()}
          />
        }
      />
      <Divider />
      <Row
        icon="download"
        title={t("common.import")}
        subtitle={importText}
        trailing={
          <MutationButton
            mutation={importing}
            label={t("common.import")}
            pendingLabel={t("backup.importing")}
            variant="tonal"
            disabled={exporting.isPending}
            onPress={() => importing.mutate()}
          />
        }
      />
      <Divider />
      <Pressable
        onPress={() => router.push("/paste")}
        accessibilityRole="button"
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      >
        <Row
          icon="content_paste"
          title={t("backup.pasteAList")}
          subtitle={linesLeft > 0 ? t("paste.continueLeft", { number: linesLeft }) : t("backup.pasteHint")}
          trailing={<AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />}
        />
      </Pressable>
      <Divider />
      <Pressable
        onPress={() => router.push("/trakt")}
        accessibilityRole="button"
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      >
        <Row
          icon="sync"
          title="Trakt"
          subtitle={describeTrakt(isConnected, isInSync)}
          trailing={<AppIcon name="chevron_right" size={24} color={colors.onSurfaceVariant} />}
        />
      </Pressable>
    </Section>
  );
}
