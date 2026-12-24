import { useLocalSearchParams } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { readBackgroundCheck, scheduleBackgroundCheck, stopBackgroundCheck } from "./background-check";
import { createCheckApi, reportToServer } from "./check-api";
import { checkImport, checkPrivateLists, checkSharing, runUntilKilled, verifyAfterKill, type Log } from "./checks";
import { SessionCheck } from "./SessionCheck";

const STEPS: Record<string, (log: Log) => Promise<unknown>> = {
  lists: checkPrivateLists,
  import: checkImport,
  sharing: checkSharing,
  "until-killed": runUntilKilled,
  verify: verifyAfterKill,
  background: scheduleBackgroundCheck,
  "background-result": readBackgroundCheck,
  "background-stop": stopBackgroundCheck,
};

/**
 * Runs the app's own list and sync code on this device, in files of its own.
 * Start `pnpm serve:phone` in `apps/api`, run `adb reverse tcp:8790 tcp:8790`, and
 * open `cinq://sync-check?steps=lists,import,sharing,session`.
 */
export function SyncCheckScreen() {
  const { colors } = useAppTheme();
  const { top, bottom } = useSafeAreaInsets();
  const { steps } = useLocalSearchParams<{ steps?: string }>();
  const [lines, setLines] = useState<string[]>([]);
  const [mounted, setMounted] = useState<ReactNode>(null);
  const started = useRef(false);

  useEffect(() => {
    void SplashScreen.hideAsync();
    if (!steps || started.current) return;
    started.current = true;
    const log = async (label: string, value: unknown) => {
      setLines((all) => [...all, `${label}: ${JSON.stringify(value)}`]);
      await reportToServer(label, value);
    };
    const checkSession: (log: Log) => Promise<unknown> = async () => {
      const uid = `session-${Date.now().toString(36)}`;
      const api = await createCheckApi(uid);
      const error = await new Promise<Error | null>((resolve) =>
        setMounted(<SessionCheck uid={uid} api={api} onDone={resolve} />),
      );
      setMounted(null);
      if (error) throw error;
      await log("signing in and out", "the new list was on the server at once");
    };
    const run = async () => {
      for (const name of steps.split(",")) {
        const step = name === "session" ? checkSession : STEPS[name];
        if (!step) throw new Error(`There is no step "${name}".`);
        await step(log);
      }
    };
    run()
      .then(() => log("finished", steps))
      .catch((error: unknown) => log("failed", error instanceof Error ? error.message : String(error)));
  }, [steps]);

  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 24 }]}
    >
      <Text style={[styles.title, { color: colors.onSurface }]}>Sync check</Text>
      <Text style={{ color: colors.onSurfaceVariant }}>Uses its own databases, not your lists. Keep this screen open.</Text>
      {mounted}
      {lines.map((line, index) => (
        <Text key={index} selectable style={[styles.line, { color: colors.onSurface }]}>
          {line}
        </Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: "600" },
  line: { fontFamily: "monospace", fontSize: 12 },
});
