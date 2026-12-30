import { useMutation } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { useRef, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { BackupError } from "@/data-access-layer/library/backup/format";
import { useLibrary, useLibraryDb } from "@/data-access-layer/library/provider";
import type { TraktCode } from "@/data-access-layer/library/trakt/api";
import { isEmptyPlan, type TraktPlan } from "@/data-access-layer/library/trakt/import";
import {
  connectTraktMutation,
  disconnectTraktMutation,
  importTraktMutation,
  pickTraktExportMutation,
  readTraktAccountMutation,
  syncNow,
} from "@/data-access-layer/library/trakt/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { formatAgoInline } from "@/lib/format-ago";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { t } from "@/locales/text";
import { setTraktInSync, useTrakt } from "@/store/trakt-store";
import { Divider, Row, Section } from "./settings-ui";

/** What went wrong, in words for the user. */
const describe = (error: Error, other: string) => (error instanceof BackupError ? error.message : other);

/** Everything about Trakt: the connection, keeping in sync, and importing once. For Settings and the introduction. */
export function TraktSections() {
  const { colors } = useAppTheme();
  const isConnected = useTrakt((s) => s.isConnected);
  return (
    <View style={styles.sections}>
      <Section title={t("trakt.account")}>
        <ConnectionRow />
        {isConnected ? (
          <>
            <Divider />
            <SyncRow />
          </>
        ) : null}
      </Section>
      <ImportSection isConnected={isConnected} />
      {/* Trakt asks for this sentence. */}
      <Text style={[styles.credit, { color: colors.onSurfaceVariant }]}>
        {t("trakt.credit")}
      </Text>
    </View>
  );
}

function ConnectionRow() {
  const { isConnected, username, error } = useTrakt();
  const [code, setCode] = useState<TraktCode | null>(null);
  const attempt = useRef<AbortController | null>(null);
  const connecting = useMutation({ ...connectTraktMutation(setCode), onSettled: () => setCode(null) });
  const disconnecting = useMutation(disconnectTraktMutation());

  if (isConnected) {
    return (
      <Row
        icon="link"
        title={username ? t("trakt.connectedAs", { name: username }) : t("trakt.connected")}
        subtitle={t("trakt.connectedHint")}
        trailing={
          <MutationButton
            mutation={disconnecting}
            label={t("trakt.disconnect")}
            pendingLabel={t("trakt.disconnecting")}
            variant="text"
            onPress={() => disconnecting.mutate()}
          />
        }
      />
    );
  }

  let text = t("trakt.connectHint");
  if (code) text = t("trakt.waitingForApproval");
  else if (connecting.error) text = describe(connecting.error, t("trakt.couldntConnect"));
  // Why the last connection ended.
  else if (error) text = error;
  return (
    <>
      <Row
        icon="link"
        title={t("trakt.connectYourAccount")}
        subtitle={text}
        trailing={
          <MutationButton
            mutation={connecting}
            label={t("trakt.connect")}
            pendingLabel={t("trakt.connecting")}
            variant="tonal"
            onPress={() => {
              attempt.current = new AbortController();
              connecting.mutate(attempt.current.signal);
            }}
          />
        }
      />
      {code ? (
        <CodeDialog
          code={code}
          onCancel={() => {
            attempt.current?.abort();
            connecting.reset();
            setCode(null);
          }}
        />
      ) : null}
    </>
  );
}

function SyncRow() {
  const { colors } = useAppTheme();
  const db = useLibraryDb();
  const { isInSync, isSyncing, syncedAt, error } = useTrakt();
  const [isAsking, setIsAsking] = useState(false);

  let text = t("trakt.syncHint");
  if (error) text = error;
  else if (isSyncing) text = syncedAt === null ? t("trakt.combiningBothKeepCinqOpen") : t("trakt.syncing");
  else if (isInSync && syncedAt !== null) text = t("trakt.synced", { ago: formatAgoInline(syncedAt) });
  return (
    <>
      <Row
        icon="sync"
        title={t("trakt.keepInSync")}
        subtitle={text}
        trailing={
          <Switch
            accessibilityLabel={t("trakt.keepInSyncWithTrakt")}
            value={isInSync}
            onValueChange={(next) => {
              if (next) setIsAsking(true);
              else setTraktInSync(false);
            }}
            trackColor={{ false: colors.surfaceContainerHighest, true: colors.primary }}
            thumbColor={isInSync ? colors.onPrimary : colors.outline}
          />
        }
      />
      {isInSync ? (
        <View style={styles.syncNow}>
          <ActionButton label={t("trakt.syncNow")} variant="text" disabled={isSyncing} onPress={() => void syncNow(db)} />
        </View>
      ) : null}
      {isAsking ? (
        <SyncDialog
          onDismiss={() => setIsAsking(false)}
          onConfirm={() => {
            setIsAsking(false);
            setTraktInSync(true);
          }}
        />
      ) : null}
    </>
  );
}

/** It changes the user's account on Trakt, so it says how before it starts. */
function SyncDialog({ onDismiss, onConfirm }: { onDismiss: () => void; onConfirm: () => void }) {
  const { colors } = useAppTheme();
  const { watchedEpisodes, watchedMovies } = useLibrary();
  const episodes = [...watchedEpisodes.values()].reduce((sum, show) => sum + show.size, 0);
  const line = [styles.line, { color: colors.onSurface }];
  return (
    <Portal>
      <AppDialog visible onDismiss={onDismiss} style={[styles.dialog, { backgroundColor: colors.surfaceContainerHigh }]}>
        <Dialog.Title>{t("trakt.syncQuestion")}</Dialog.Title>
        <Dialog.Content style={styles.dialogText}>
          <Text style={line}>
            {t("trakt.syncFirst", {
              episodes: t("trakt.watchedEpisodes", { count: episodes }),
              movies: t("common.movieCount", { count: watchedMovies.size }),
            })}
          </Text>
          <Text style={line}>
            {t("trakt.syncAfter")}
          </Text>
          <Text style={[styles.note, { color: colors.onSurfaceVariant }]}>
            {t("trakt.yourListsArentSynced")}
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{t("common.cancel")}</Button>
          <Button onPress={onConfirm}>{t("trakt.turnOn")}</Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

const NOTHING_NEW = t("trakt.nothingNew");
const isNothingNew = (found: TraktPlan | null | undefined) => Boolean(found && isEmptyPlan(found));

/** Adds lists and what was watched once, from the account or from the file people can download on Trakt. */
function ImportSection({ isConnected }: { isConnected: boolean }) {
  const db = useLibraryDb();
  const [rows, setRows] = useState(0);
  const [progress, setProgress] = useState(0);
  const [plan, setPlan] = useState<TraktPlan | null>(null);
  const showPlan = (found: TraktPlan | null) => {
    if (found && !isEmptyPlan(found)) setPlan(found);
  };
  const reading = useMutation({ ...readTraktAccountMutation(db, setRows), onSuccess: showPlan });
  const picking = useMutation({ ...pickTraktExportMutation(db), onSuccess: showPlan });
  const adding = useMutation(importTraktMutation(db, setProgress));
  // Both would add the same episodes.
  const isSyncing = useTrakt((s) => s.isSyncing);
  const isBusy = reading.isPending || picking.isPending || adding.isPending || isSyncing;
  const start = () => {
    reading.reset();
    picking.reset();
    adding.reset();
    setRows(0);
    setProgress(0);
  };

  let text = isConnected ? t("trakt.importHint") : t("trakt.connectYourAccountFirst");
  if (reading.isPending) text = rows > 0 ? t("trakt.readingEntries", { count: rows }) : t("trakt.reading");
  else if (reading.error) text = describe(reading.error, t("trakt.couldntReadAccount"));
  else if (isNothingNew(reading.data)) text = NOTHING_NEW;

  let fileText = t("trakt.importFileHint");
  if (picking.error) fileText = describe(picking.error, t("trakt.couldntReadFile"));
  else if (isNothingNew(picking.data)) fileText = NOTHING_NEW;

  let result: string | null = null;
  if (adding.isPending) result = t("trakt.adding", { percent: Math.floor(progress * 100) });
  else if (adding.error) result = t("trakt.importStopped");
  else if (adding.isSuccess) result = t("trakt.importDone");

  return (
    <Section title={t("trakt.importOnce")}>
      <Row
        icon="download"
        title={t("trakt.fromYourAccount")}
        subtitle={text}
        disabled={!isConnected}
        trailing={
          <MutationButton
            mutation={reading}
            label={t("common.import")}
            pendingLabel={t("trakt.reading")}
            variant="tonal"
            disabled={isBusy || !isConnected}
            onPress={() => {
              start();
              reading.mutate(new AbortController().signal);
            }}
          />
        }
      />
      <Divider />
      <Row
        icon="folder"
        title={t("trakt.fromAFile")}
        subtitle={fileText}
        trailing={
          <MutationButton
            mutation={picking}
            label={t("trakt.choose")}
            pendingLabel={t("trakt.reading")}
            variant="tonal"
            disabled={isBusy}
            onPress={() => {
              start();
              picking.mutate();
            }}
          />
        }
      />
      {result ? (
        <>
          <Divider />
          <Row icon={adding.isSuccess ? "check" : "download"} title={t("common.import")} subtitle={result} />
        </>
      ) : null}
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
    </Section>
  );
}

/** Closes itself once Trakt says that the code was approved. */
function CodeDialog({ code, onCancel }: { code: TraktCode; onCancel: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Portal>
      <AppDialog
        visible
        dismissable={false}
        onDismiss={onCancel}
        style={[styles.dialog, { backgroundColor: colors.surfaceContainerHigh }]}
      >
        <Dialog.Title>{t("trakt.connectTrakt")}</Dialog.Title>
        <Dialog.Content style={styles.dialogText}>
          <Text style={[styles.line, { color: colors.onSurface }]}>
            {t("trakt.codeHint")}
          </Text>
          <Text selectable style={[styles.code, { color: colors.primary }]}>
            {code.userCode}
          </Text>
          <Text style={[styles.note, { color: colors.onSurfaceVariant }]}>
            {t("trakt.codeNote")}
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onCancel}>{t("common.cancel")}</Button>
          <Button onPress={() => void WebBrowser.openBrowserAsync(code.url)}>{t("trakt.openTrakt")}</Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

function PlanDialog({ plan, onDismiss, onConfirm }: { plan: TraktPlan; onDismiss: () => void; onConfirm: () => void }) {
  const { colors } = useAppTheme();
  const { lists, items, watched_episodes, watched_movies } = plan.data;
  const line = [styles.line, { color: colors.onSurface }];
  const note = [styles.note, { color: colors.onSurfaceVariant }];
  return (
    <Portal>
      <AppDialog visible onDismiss={onDismiss} style={[styles.dialog, { backgroundColor: colors.surfaceContainerHigh }]}>
        <Dialog.Title>{t("trakt.addThisFromTrakt")}</Dialog.Title>
        <Dialog.ScrollArea style={styles.dialogContent}>
          {lists.map((list) => (
            <Text key={list.id} style={line}>
              {list.name}: {t("common.titles", { count: items.filter((item) => item.list_id === list.id).length })}
            </Text>
          ))}
          {watched_episodes.length > 0 ? (
            <Text style={line}>{t("trakt.watchedEpisodes", { count: watched_episodes.length })}</Text>
          ) : null}
          {watched_movies.length > 0 ? <Text style={line}>{t("trakt.watchedMovies", { count: watched_movies.length })}</Text> : null}
          <Text style={note}>
            {t("trakt.importNote")}
          </Text>
          {plan.skipped > 0 ? (
            <Text style={note}>
              {t("trakt.skipped", { count: plan.skipped })}
            </Text>
          ) : null}
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{t("common.cancel")}</Button>
          <Button onPress={onConfirm}>{t("trakt.add")}</Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 20 },
  syncNow: { alignItems: "flex-end", paddingHorizontal: 12, paddingBottom: 10 },
  credit: { fontSize: 12, lineHeight: 16, paddingHorizontal: 8 },
  dialog: { maxHeight: "80%" },
  dialogContent: { gap: 8, paddingVertical: 16 },
  dialogText: { gap: 12 },
  line: { fontSize: 15, lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 18 },
  code: { fontSize: 30, fontWeight: "700", letterSpacing: 4, textAlign: "center", paddingVertical: 8 },
});
