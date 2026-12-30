import { Pressable, StyleSheet, View } from "react-native";
import { ProgressBar } from "@/components/progress/ProgressBar";
import { episodeRange, movieText, showText } from "@/components/progress/release-text";
import { TickButton } from "@/components/progress/TickButton";
import { TitleRow } from "@/components/progress/TitleRow";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";
import type { ListRow } from "./list-sections";

function textOf(row: ListRow, today: string, region: string): { main: string; detail: string } {
  if (!row.progress) return { main: row.item.release_date?.slice(0, 4) ?? "", detail: "" };
  return row.type === "tv" ? showText(row.progress, today) : movieText(row.progress, today, region);
}

/** What the tick is for, or null when there is nothing to tick yet. */
export function tickOf(row: ListRow): { isOn: boolean; label: string } | null {
  const { title } = row.item;
  if (!row.progress) return null;
  if (row.type === "tv") {
    const { state, season, episode } = row.progress;
    if (state !== "ready") return null;
    return {
      isOn: false,
      label: t("progress.isWatched", { title: `${title} ${episodeRange(season ?? 1, episode ?? 1)}` }),
    };
  }
  const { state, is_watched } = row.progress;
  const isOut = state === "digital" || state === "released" || state === "in_theatres";
  if (!isOut && !is_watched) return null;
  return { isOn: is_watched, label: t("progress.isWatched", { title }) };
}

/** A title in a list: where you are in it, a tick, and a button to take it out of the list. */
export function WatchRow({
  row,
  listName,
  today,
  region,
  onTick,
  onRemove,
  onOpen,
}: {
  row: ListRow;
  listName: string;
  today: string;
  region: string;
  onTick: () => void;
  onRemove: () => void;
  /** Undefined opens its details. */
  onOpen: (() => void) | undefined;
}) {
  const { colors } = useAppTheme();
  const { item } = row;
  const { main, detail } = textOf(row, today, region);
  const tick = tickOf(row);
  return (
    <TitleRow
      type={item.media_type}
      id={item.id}
      title={item.title}
      posterPath={item.poster_path}
      main={main}
      detail={detail}
      onOpen={onOpen}
      trailing={
        <View style={styles.buttons}>
          <Pressable
            onPress={onRemove}
            hitSlop={{ top: 10, right: 14, left: 10, bottom: 2 }}
            accessibilityRole="button"
            accessibilityLabel={t("lists.removeFrom", { title: item.title, list: listName })}
            android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 20 }}
            style={styles.remove}
          >
            <AppIcon name="close" size={18} color={colors.onSurfaceVariant} />
          </Pressable>
          {tick ? <TickButton isOn={tick.isOn} label={tick.label} onPress={onTick} /> : null}
        </View>
      }
    >
      {row.type === "tv" && row.progress?.state === "ready" ? (
        <ProgressBar value={row.progress.watched} total={row.progress.aired} />
      ) : null}
    </TitleRow>
  );
}

const styles = StyleSheet.create({
  buttons: { alignSelf: "stretch", width: 40, alignItems: "center", justifyContent: "space-between" },
  remove: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
});
