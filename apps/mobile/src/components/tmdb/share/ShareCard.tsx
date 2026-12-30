import { Image, StyleSheet, Text, View, type HostInstance } from "react-native";
import type { Ref } from "react";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { Glasses } from "@/components/shared/icons/Glasses";
import { BRAND_OVERRIDES, SPLASH } from "@/hooks/theme/brand";
import { withAlpha } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";

/** Always laid out at this size, so that every phone makes the same picture. */
export const SHARE_CARD_SIZE = 360;
const BACKDROP_HEIGHT = 240;
/** A little further than the backdrop, or its edge shows as a thin line. */
const FADE_HEIGHT = BACKDROP_HEIGHT + 2;

/** Always Cinq's own dark look, whatever theme the app has. */
const colors = BRAND_OVERRIDES.dark;
const SURFACE = "#16141B";

export interface ShareCardTitle {
  title: string;
  tagline?: string;
  /** Year, length and status on one line. */
  facts: string;
  rating?: string;
  votes?: number;
  backdrop: string | null;
  poster: string | null;
  isMovie: boolean;
}

/**
 * The top of a title's page as a picture to share: backdrop, poster and facts, with the Cinq logo.
 *
 * Uses React Native's own Image: expo-image may keep its pictures in graphics memory on Android,
 * where a capture can't read them.
 */
export function ShareCard({
  ref,
  title,
  tagline,
  facts,
  rating,
  votes,
  backdrop,
  poster,
  isMovie,
  onPictureReady,
}: ShareCardTitle & {
  ref?: Ref<HostInstance>;
  /** Called with the address of a picture once it is there, or once it failed. */
  onPictureReady: (uri: string) => void;
}) {
  const behind = backdrop ?? poster;
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.backdrop}>
        {behind ? (
          <Image
            source={{ uri: behind }}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            fadeDuration={0}
            blurRadius={backdrop ? 0 : 12}
            onLoadEnd={backdrop ? () => onPictureReady(backdrop) : undefined}
          />
        ) : null}
        <Svg style={styles.fade} width={SHARE_CARD_SIZE} height={FADE_HEIGHT}>
          <Defs>
            <LinearGradient id="share-card-fade" x1="0" y1="0" x2="0" y2="1">
              {/* Dark enough for the first line of a long title, also over a white picture. */}
              <Stop offset="0.2" stopColor={SURFACE} stopOpacity={0} />
              <Stop offset="0.5" stopColor={SURFACE} stopOpacity={0.72} />
              <Stop offset="0.97" stopColor={SURFACE} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#share-card-fade)" />
        </Svg>
      </View>

      <View style={styles.brand}>
        <Glasses width={22} color={SPLASH.logo} />
        <Text allowFontScaling={false} style={styles.brandName}>
          Cinq
        </Text>
      </View>

      <View style={styles.header}>
        <View style={styles.poster}>
          <AppIcon name={isMovie ? "movie" : "tv"} size={40} color={colors.onSurfaceVariant} />
          {poster ? (
            <Image
              source={{ uri: poster }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              fadeDuration={0}
              onLoadEnd={() => onPictureReady(poster)}
            />
          ) : null}
        </View>
        <View style={styles.headerText}>
          <Text allowFontScaling={false} numberOfLines={3} style={styles.title}>
            {title}
          </Text>
          {tagline ? (
            <Text allowFontScaling={false} numberOfLines={3} style={styles.tagline}>
              “{tagline}”
            </Text>
          ) : null}
          {facts ? (
            <Text allowFontScaling={false} numberOfLines={2} style={styles.facts}>
              {facts}
            </Text>
          ) : null}
          {rating ? (
            <View style={styles.ratingPill}>
              <AppIcon name="star" size={16} color={colors.onPrimaryContainer} />
              <Text allowFontScaling={false} style={styles.rating}>
                {rating}
              </Text>
              {votes ? (
                <Text allowFontScaling={false} style={styles.votes}>
                  {t("details.votes", { count: votes })}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: SHARE_CARD_SIZE, height: SHARE_CARD_SIZE, backgroundColor: SURFACE, overflow: "hidden" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: BACKDROP_HEIGHT,
    backgroundColor: colors.surfaceContainerHighest,
  },
  fade: { position: "absolute", top: 0, left: 0 },
  brand: {
    position: "absolute",
    top: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: withAlpha(SURFACE, 0.78),
  },
  brandName: { fontSize: 15, lineHeight: 20, fontWeight: "700", color: colors.onSurface },
  // From the bottom up: a long title grows over the picture, not out of the card.
  header: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 20,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 16,
  },
  poster: {
    width: 116,
    height: 174,
    borderRadius: 16,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceContainerHighest,
  },
  headerText: { flex: 1, gap: 6 },
  title: { fontSize: 22, fontWeight: "700", lineHeight: 28, color: colors.onSurface },
  tagline: { fontSize: 13, lineHeight: 18, fontStyle: "italic", color: colors.onSurfaceVariant },
  facts: { fontSize: 13, lineHeight: 18, color: colors.onSurfaceVariant },
  ratingPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: colors.primaryContainer,
  },
  rating: { fontSize: 15, fontWeight: "700", color: colors.onPrimaryContainer },
  votes: { fontSize: 12, opacity: 0.8, color: colors.onPrimaryContainer },
});
