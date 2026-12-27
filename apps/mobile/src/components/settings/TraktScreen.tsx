import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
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
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { formatAgoInline } from "@/lib/format-ago";
import { MutationButton } from "@/lib/tanstack/query/MutationButton";
import { setTraktInSync, useTrakt } from "@/store/trakt-store";
import { Divider, Row, Section } from "./settings-ui";

const count = (number: number, one: string, many = `${one}s`) =>
  `${number.toLocaleString()} ${number === 1 ? one : many}`;

/** What went wrong, in words for the user. */
const describe = (error: Error, other: string) => (error instanceof BackupError ? error.message : other);

/** Everything about Trakt: the connection, keeping in sync, and importing once. */
export function TraktScreen() {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  const isConnected = useTrakt((s) => s.isConnected);
  return (
    <View style={[styles.screen, { backgroundColor: colors.surface }]}>
      <View style={[styles.topBar, { paddingTop: top }]}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
          style={styles.back}
        >
          <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
        </Pressable>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.onSurface }]}>
          Trakt
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={[contentWidth.rows, styles.content, { paddingBottom: bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <Section title="Account">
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
          Cinq uses Trakt but is not endorsed or certified by Trakt.
        </Text>
      </ScrollView>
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
        title={username ? `Connected as ${username}` : "Connected"}
        subtitle="Disconnecting keeps everything in Cinq and on Trakt."
        trailing={
          <MutationButton
            mutation={disconnecting}
            label="Disconnect"
            pendingLabel="Disconnecting…"
            variant="text"
            onPress={() => disconnecting.mutate()}
          />
        }
      />
    );
  }

  let text = "Import your lists and history, and keep both in sync.";
  if (code) text = "Waiting for you to approve Cinq on Trakt.";
  else if (connecting.error) text = describe(connecting.error, "Couldn't connect to Trakt. Try again.");
  // Why the last connection ended.
  else if (error) text = error;
  return (
    <>
      <Row
        icon="link"
        title="Connect your account"
        subtitle={text}
        trailing={
          <MutationButton
            mutation={connecting}
            label="Connect"
            pendingLabel="Connecting…"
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

  let text = "What you watch in Cinq also counts on Trakt, and the other way round.";
  if (error) text = error;
  else if (isSyncing) text = syncedAt === null ? "Combining both. Keep Cinq open." : "Syncing…";
  else if (isInSync && syncedAt !== null) text = `Synced: ${formatAgoInline(syncedAt)}`;
  return (
    <>
      <Row
        icon="sync"
        title="Keep in sync"
        subtitle={text}
        trailing={
          <Switch
            accessibilityLabel="Keep in sync with Trakt"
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
          <ActionButton label="Sync now" variant="text" disabled={isSyncing} onPress={() => void syncNow(db)} />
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
        <Dialog.Title>Keep in sync with Trakt?</Dialog.Title>
        <Dialog.Content style={styles.dialogText}>
          <Text style={line}>
            First, Cinq gets your Trakt history and sends what Trakt is missing of your{" "}
            {count(episodes, "watched episode")} and {count(watchedMovies.size, "movie")}. Nothing is removed.
          </Text>
          <Text style={line}>
            After that, marking something as watched counts in both. Unmarking removes it from both, with every time you
            watched it on Trakt.
          </Text>
          <Text style={[styles.note, { color: colors.onSurfaceVariant }]}>
            Your lists aren&apos;t synced.
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Cancel</Button>
          <Button onPress={onConfirm}>Turn on</Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

const NOTHING_NEW = "Nothing new: Cinq already has all of it.";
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

  let text = isConnected ? "Your lists, and what you watched." : "Connect your account first.";
  if (reading.isPending) text = rows > 0 ? `Reading… ${count(rows, "entry", "entries")}` : "Reading…";
  else if (reading.error) text = describe(reading.error, "Couldn't read your Trakt account. Try again.");
  else if (isNothingNew(reading.data)) text = NOTHING_NEW;

  let fileText = "Export your data on trakt.tv, in Settings under Data, and choose the ZIP file here.";
  if (picking.error) fileText = describe(picking.error, "Couldn't read this file. Try again.");
  else if (isNothingNew(picking.data)) fileText = NOTHING_NEW;

  let result: string | null = null;
  if (adding.isPending) result = `Adding… ${Math.floor(progress * 100)}%`;
  else if (adding.error) result = "It stopped halfway. Import again to add the rest.";
  else if (adding.isSuccess) result = "Added. Posters and dates come in while Cinq is open.";

  return (
    <Section title="Import once">
      <Row
        icon="download"
        title="From your account"
        subtitle={text}
        disabled={!isConnected}
        trailing={
          <MutationButton
            mutation={reading}
            label="Import"
            pendingLabel="Reading…"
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
        title="From a file"
        subtitle={fileText}
        trailing={
          <MutationButton
            mutation={picking}
            label="Choose"
            pendingLabel="Reading…"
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
          <Row icon={adding.isSuccess ? "check" : "download"} title="Import" subtitle={result} />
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
        <Dialog.Title>Connect Trakt</Dialog.Title>
        <Dialog.Content style={styles.dialogText}>
          <Text style={[styles.line, { color: colors.onSurface }]}>
            Open Trakt, check that it shows this code, and approve Cinq. Then come back here.
          </Text>
          <Text selectable style={[styles.code, { color: colors.primary }]}>
            {code.userCode}
          </Text>
          <Text style={[styles.note, { color: colors.onSurfaceVariant }]}>
            Nothing on Trakt changes until you turn on Keep in sync.
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onCancel}>Cancel</Button>
          <Button onPress={() => void WebBrowser.openBrowserAsync(code.url)}>Open Trakt</Button>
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
        <Dialog.Title>Add this from Trakt?</Dialog.Title>
        <Dialog.ScrollArea style={styles.dialogContent}>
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
            Nothing in Cinq is changed or removed. Your Trakt ratings aren&apos;t imported yet.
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
      </AppDialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingBottom: 8 },
  back: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "700" },
  content: { paddingHorizontal: 16, gap: 20 },
  syncNow: { alignItems: "flex-end", paddingHorizontal: 12, paddingBottom: 10 },
  credit: { fontSize: 12, lineHeight: 16, paddingHorizontal: 8 },
  dialog: { maxHeight: "80%" },
  dialogContent: { gap: 8, paddingVertical: 16 },
  dialogText: { gap: 12 },
  line: { fontSize: 15, lineHeight: 22 },
  note: { fontSize: 13, lineHeight: 18 },
  code: { fontSize: 30, fontWeight: "700", letterSpacing: 4, textAlign: "center", paddingVertical: 8 },
});
