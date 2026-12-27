import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { StyleSheet, Text } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { hasUnwatchedBefore, type EpisodeRow } from "@/data-access-layer/library/progress/progress-rows";
import {
  setEpisodeWatchedMutation,
  setWatchedUpToMutation,
} from "@/data-access-layer/library/progress/queries";
import { useLibrary, useLibraryDb } from "@/data-access-layer/library/provider";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useToday } from "@/hooks/use-today";
import { episodeRange } from "./release-text";

/** Ticking episodes of a show. Render `question`: it asks about earlier ones that aren't ticked. */
export function useEpisodeTicks(showId: number) {
  const { colors } = useAppTheme();
  const today = useToday();
  const db = useLibraryDb();
  const library = useLibrary();
  const { mutate: setWatched } = useMutation(setEpisodeWatchedMutation(db));
  const { mutate: watchUpTo, isError } = useMutation(setWatchedUpToMutation(db));
  const [asking, setAsking] = useState<EpisodeRow | null>(null);

  const tick = useCallback(
    (row: EpisodeRow) => {
      const input = { showId, season: row.season, episode: row.episode };
      if (row.is_watched) setWatched({ ...input, watched: false });
      else if (hasUnwatchedBefore(library, showId, row.season, row.episode, today)) setAsking(row);
      else setWatched({ ...input, watched: true });
    },
    [library, setWatched, showId, today],
  );
  const answer = (withEarlier: boolean) => {
    if (!asking) return;
    const input = { showId, season: asking.season, episode: asking.episode };
    if (withEarlier) watchUpTo({ ...input, today });
    else setWatched({ ...input, watched: true });
    setAsking(null);
  };

  const question = asking ? (
    <Portal>
      <AppDialog visible onDismiss={() => setAsking(null)} style={{ backgroundColor: colors.surfaceContainerHigh }}>
        <Dialog.Title>Earlier episodes too?</Dialog.Title>
        <Dialog.Content>
          <Text style={[styles.text, { color: colors.onSurfaceVariant }]}>
            Some episodes before {episodeRange(asking.season, asking.episode)} aren&apos;t marked as watched.
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={() => answer(false)}>Only this one</Button>
          <Button onPress={() => answer(true)}>Mark all of them</Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  ) : null;

  return { tick, question, couldNotLoadEarlier: isError };
}

const styles = StyleSheet.create({ text: { fontSize: 14, lineHeight: 20 } });
