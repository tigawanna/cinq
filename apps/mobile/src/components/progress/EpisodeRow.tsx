import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { EpisodeRow as Episode } from "@/data-access-layer/library/progress/progress-rows";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { formatDay } from "@/lib/calendar-date";
import { t } from "@/locales/text";
import { formatRuntime } from "@/types/unified-media";
import { episodeRange } from "./release-text";
import { TickButton } from "./TickButton";

export const isOut = (episode: Episode, today: string) => episode.air_date !== null && episode.air_date <= today;

/** One episode: its number, name, day, and a tick once it is out. */
export const EpisodeRow = memo(function EpisodeRow({
  row,
  today,
  onTick,
}: {
  row: Episode;
  today: string;
  onTick: (row: Episode) => void;
}) {
  const { colors } = useAppTheme();
  const out = isOut(row, today);
  const date = row.air_date ? formatDay(row.air_date, today) : t("release.noDateYet");
  const detail = [date, formatRuntime(row.runtime)].filter(Boolean).join(" · ");
  return (
    <View style={styles.episode}>
      <Text style={[styles.number, { color: colors.onSurfaceVariant }]}>{row.episode}</Text>
      <View style={styles.text}>
        <Text numberOfLines={2} style={[styles.name, { color: out ? colors.onSurface : colors.onSurfaceVariant }]}>
          {row.name || t("progress.episode", { episode: row.episode })}
        </Text>
        <Text style={[styles.detail, { color: out ? colors.onSurfaceVariant : colors.primary }]}>{detail}</Text>
      </View>
      {out || row.is_watched ? (
        <TickButton
          isOn={row.is_watched}
          label={t("progress.isWatched", { title: episodeRange(row.season, row.episode) })}
          onPress={() => onTick(row)}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  episode: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  number: { width: 28, fontSize: 15, fontWeight: "700", textAlign: "center" },
  text: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontWeight: "600", lineHeight: 20 },
  detail: { fontSize: 13, lineHeight: 18 },
});
