import type { MediaType } from "@cinq/tmdb";
import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { PosterImage, usePosterLink } from "@/components/tmdb/MediaCard";
import { prefetchTitle } from "@/data-access-layer/tmdb/prefetch";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { getPosterUrl } from "@/types/unified-media";

interface TitleRowProps {
  type: MediaType;
  id: number;
  title: string;
  posterPath: string | null;
  main: string;
  detail: string;
  /** A small label above the title, such as "Running now". */
  status?: string;
  isStatusActive?: boolean;
  /** Under the text, such as a progress bar. */
  children?: ReactNode;
  trailing?: ReactNode;
  /** What a tap does, if not opening its details. */
  onOpen?: () => void;
}

/** One saved title: poster, name, two lines about it. */
export const TitleRow = memo(function TitleRow({
  type,
  id,
  title,
  posterPath,
  main,
  detail,
  status,
  isStatusActive = false,
  children,
  trailing,
  onOpen,
}: TitleRowProps) {
  const { colors } = useAppTheme();
  const posterUri = getPosterUrl(posterPath, "w185");
  const item = { id, media_type: type };
  const { posterRef, isAway, open } = usePosterLink(item, posterUri);
  return (
    <Pressable
      onPress={onOpen ?? open}
      onPressIn={() => void prefetchTitle(item)}
      android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
      accessibilityRole="button"
      accessibilityLabel={[title, status, main, detail].filter(Boolean).join(", ")}
      style={[styles.row, { backgroundColor: colors.surfaceContainerLow }]}
    >
      <View style={isAway && styles.away}>
        <PosterImage ref={posterRef} uri={posterUri} style={styles.poster} />
      </View>
      <View style={styles.body}>
        {status ? (
          <View
            style={[
              styles.status,
              { backgroundColor: isStatusActive ? colors.primaryContainer : colors.surfaceContainerHighest },
            ]}
          >
            <Text
              style={[
                styles.statusText,
                { color: isStatusActive ? colors.onPrimaryContainer : colors.onSurfaceVariant },
              ]}
            >
              {status}
            </Text>
          </View>
        ) : null}
        <Text numberOfLines={1} style={[styles.title, { color: colors.onSurface }]}>
          {title}
        </Text>
        <Text numberOfLines={2} style={[styles.line, { color: colors.onSurface }]}>
          {main}
        </Text>
        {detail ? (
          <Text numberOfLines={2} style={[styles.line, { color: colors.onSurfaceVariant }]}>
            {detail}
          </Text>
        ) : null}
        {children}
      </View>
      {trailing}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginHorizontal: 12,
    marginBottom: 8,
    padding: 10,
    paddingRight: 14,
    borderRadius: 20,
    overflow: "hidden",
  },
  away: { opacity: 0 },
  poster: { width: 56, height: 84, borderRadius: 10 },
  body: { flex: 1, gap: 3 },
  status: { alignSelf: "flex-start", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, marginBottom: 2 },
  statusText: { fontSize: 11.5, lineHeight: 16, fontWeight: "700" },
  title: { fontSize: 16, fontWeight: "700", lineHeight: 21 },
  line: { fontSize: 13.5, lineHeight: 18 },
});
