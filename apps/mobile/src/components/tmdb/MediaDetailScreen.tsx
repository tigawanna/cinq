import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  BackHandler,
  FlatList,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type DimensionValue,
  type HostInstance,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  interpolate,
  ReduceMotion,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import {
  findIncomingFlight,
  measureView,
  onSlotMeasured,
  RETURN_DURATION,
  returnPoster,
  usePosterFlights,
} from "@/components/shared/transitions/poster-flight";
import { ActionButton } from "@/components/shared/ui/ActionButton";
import { Spinner } from "@/components/shared/ui/Spinner";
import { TurnHeight } from "@/components/shared/ui/TurnHeight";
import { ErrorScreen } from "@/components/state-screens/ErrorScreen";
import { LoadingScreen } from "@/components/state-screens/LoadingScreen";
import { useQuickAdd } from "@/components/watchlist/quick-add/quick-add-store";
import { useRecommendations, useTitleDetails } from "@/data-access-layer/tmdb/live-queries";
import { findTitlePreview } from "@/data-access-layer/tmdb/preview";
import { genresQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { useTitleAlerts } from "@/data-access-layer/library/alerts/queries";
import { savedTitle } from "@/data-access-layer/library/library";
import { useLibrary, useSettings } from "@/data-access-layer/library/provider";
import { useSavedIn } from "@/data-access-layer/library/saved-titles";
import { useWatchlists } from "@/data-access-layer/library/watchlist-queries";
import type { CastMember, MediaDetails, MediaType } from "@cinq/tmdb";
import { useCatalogueAccess } from "@/store/data-source-store";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { contentWidth, useWindowSize } from "@/hooks/use-window-size";
import { t } from "@/locales/text";
import {
  formatRating,
  formatRuntime,
  getBackdropUrl,
  getDisplayTitle,
  getPosterUrl,
  getProfileUrl,
  getReleaseYear,
  type MediaLike,
} from "@/types/unified-media";
import { GenreChips } from "./GenreChips";
import { cardHeight } from "./card-height";
import { MediaCard } from "./MediaCard";
import { ProgressSection } from "./ProgressSection";
import { fillShareText } from "./share/share-text";
import { ShareTitleDialog } from "./share/ShareTitleDialog";
import { TmdbSetupScreen } from "./TmdbSetupScreen";

const TOP_BAR_HEIGHT = 64;
const POSTER_OVERLAP = 72;
const PAGE_PADDING = 16;

/** Below the status bar. The poster overlaps the lower part. */
function backdropHeight(width: number, height: number): number {
  // Higher in a wide window, or little of the picture is left; never most of a low one.
  return Math.round(Math.min(Math.max(236, width * 0.36), Math.max(160, height * 0.45)));
}

function runtimeOf(details: MediaDetails): string | undefined {
  if ("runtime" in details) return formatRuntime(details.runtime);
  if ("episode_run_time" in details) return formatRuntime(details.episode_run_time?.[0]);
  return undefined;
}

function seasonsOf(details: MediaDetails): string | undefined {
  if (!("number_of_seasons" in details) || !details.number_of_seasons) return undefined;
  return t("details.seasons", { count: details.number_of_seasons });
}

function CastRow({ cast, inset }: { cast: CastMember[]; inset: number }) {
  const { colors } = useAppTheme();
  if (cast.length === 0) return null;
  return (
    <FlatList
      horizontal
      data={cast.slice(0, 20)}
      keyExtractor={(member) => String(member.id)}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.hList, { paddingHorizontal: inset }]}
      renderItem={({ item }) => {
        const uri = getProfileUrl(item.profile_path, "w185");
        return (
          <View style={styles.castItem}>
            <View style={[styles.castPhoto, { backgroundColor: colors.surfaceContainerHighest }]}>
              {uri ? (
                <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
              ) : (
                <AppIcon name="account_circle" size={36} color={colors.onSurfaceVariant} />
              )}
            </View>
            <Text numberOfLines={2} style={[styles.castName, { color: colors.onSurface }]}>
              {item.name}
            </Text>
            {item.character ? (
              <Text numberOfLines={2} style={[styles.castRole, { color: colors.onSurfaceVariant }]}>
                {item.character}
              </Text>
            ) : null}
          </View>
        );
      }}
    />
  );
}

const REC_WIDTH = 124;

function Recommendations({ type, id, inset }: { type: MediaType; id: number; inset: number }) {
  const { colors } = useAppTheme();
  const { items, isLoading } = useRecommendations(type, id);
  const { fontScale } = useWindowDimensions();
  const card = { width: REC_WIDTH, height: cardHeight("grid", REC_WIDTH, fontScale) };
  if (isLoading && items.length === 0) {
    return (
      <View style={styles.recLoading}>
        <Spinner size="small" />
      </View>
    );
  }
  if (items.length === 0) {
    return (
      <Text style={[styles.muted, { paddingHorizontal: inset, color: colors.onSurfaceVariant }]}>
        {t("details.noRecommendationsYet")}
      </Text>
    );
  }
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={(item) => item.key}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.hList, { paddingHorizontal: inset }]}
      renderItem={({ item }) => (
        <View style={card}>
          <MediaCard item={item} />
        </View>
      )}
    />
  );
}

/** Opens quick-add; says which list the title is in once it is saved. */
function SaveButton({ media }: { media: MediaLike }) {
  const { colors } = useAppTheme();
  const ref = useRef<HostInstance>(null);
  const savedIn = useSavedIn(media.media_type, media.id);
  const lists = useWatchlists();
  const pickLists = useQuickAdd((s) => s.pickLists);

  const saved = savedIn.length > 0;
  const only = savedIn.length === 1 ? lists.find((list) => list.id === savedIn[0]) : undefined;
  let label = t("details.saveToWatchlist");
  if (only) label = t("details.savedIn", { list: only.name });
  else if (saved) label = t("details.inLists", { count: savedIn.length });
  const color = saved ? colors.onSecondaryContainer : colors.onPrimary;

  return (
    <Pressable
      ref={ref}
      onPress={() => {
        const anchor = measureView(ref.current);
        if (anchor) pickLists(media, anchor);
      }}
      android_ripple={{ color: withAlpha(color, 0.16) }}
      style={[styles.saveButton, { backgroundColor: saved ? colors.secondaryContainer : colors.primary }]}
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={saved ? t("details.changeLists", { label }) : label}
    >
      <AppIcon name={saved ? "bookmark" : "bookmark_border"} size={20} color={color} />
      <Text numberOfLines={1} style={[styles.saveLabel, { color }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The detail page fades itself on Android. See DETAIL_OPTIONS in app/(container)/_layout.tsx. */
const FADES_ITSELF = Platform.OS === "android";
const PAGE_IN = { duration: 240, reduceMotion: ReduceMotion.Never };
const PAGE_OUT = { duration: 260, reduceMotion: ReduceMotion.Never };

/** Fades the page in, and out again before really going back. */
function usePageFade(sendPosterBack: () => boolean) {
  const router = useRouter();
  const navigation = useNavigation();
  const opacity = useSharedValue(FADES_ITSELF ? 0 : 1);
  const leaving = useRef(false);

  useEffect(() => {
    opacity.set(withTiming(1, PAGE_IN));
  }, [opacity]);

  const goBack = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    const flying = sendPosterBack();
    const pop = () => (router.canGoBack() ? router.back() : router.replace("/"));
    if (!FADES_ITSELF) return pop();
    opacity.set(withTiming(0, PAGE_OUT));
    // Unmounting this page is work: do it once nothing is moving any more.
    setTimeout(pop, flying ? RETURN_DURATION : PAGE_OUT.duration);
  }, [opacity, router, sendPosterBack]);

  useEffect(() => {
    if (!FADES_ITSELF) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!navigation.isFocused()) return false;
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [navigation, goBack]);

  const pageStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return { pageStyle, goBack };
}

/** Detail screen for one title. Saved titles open from the watchlist even before there is a TMDB key. */
export function MediaDetailScreen({ type, id }: { type: MediaType; id: number }) {
  const { colors } = useAppTheme();
  const access = useCatalogueAccess();
  const poster = usePosterSlot(`${type}:${id}`);
  const { pageStyle, goBack } = usePageFade(poster.sendBack);

  return (
    <Animated.View style={[styles.flex, { backgroundColor: colors.surface }, pageStyle]}>
      {access === "ready" ? (
        <MediaDetail type={type} id={id} poster={poster} goBack={goBack} />
      ) : (
        <>
          <DetailHeader title={type === "movie" ? t("details.movie") : t("details.show")} onBack={goBack} />
          {access === "needs_key" ? <TmdbSetupScreen embedded /> : <LoadingScreen />}
        </>
      )}
    </Animated.View>
  );
}

/** Same size as the Material app bar, but laid out at once, so the poster's place is known early. */
function DetailHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.topBar, { paddingTop: top, backgroundColor: colors.surface }]}>
      <Pressable
        onPress={onBack}
        accessibilityRole="button"
        accessibilityLabel={t("common.back")}
        android_ripple={{ color: withAlpha(colors.onSurface, 0.12), borderless: true, radius: 24 }}
        style={styles.topBarButton}
      >
        <AppIcon name="arrow_back" size={24} color={colors.onSurface} />
      </Pressable>
      <Text numberOfLines={1} accessibilityRole="header" style={[styles.topBarTitle, { color: colors.onSurface }]}>
        {title}
      </Text>
    </View>
  );
}

/**
 * Back, the bell of a saved title and share, floating over the backdrop. The bar behind them, with the
 * title, appears once the page's own title has scrolled away.
 */
function FloatingHeader({
  type,
  id,
  title,
  scrollY,
  backdrop,
  onBack,
  onShare,
}: {
  type: MediaType;
  id: number;
  title: string;
  scrollY: SharedValue<number>;
  /** Height of the picture below the status bar. */
  backdrop: number;
  onBack: () => void;
  onShare: () => void;
}) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const alerts = useTitleAlerts(type, id);
  const isSaved = useSavedIn(type, id).length > 0;
  const isTracked = useLibrary().watchedEpisodes.has(id) && type === "tv";
  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [backdrop - 60, backdrop], [0, 1], "clamp"),
  }));
  const button = (label: string, icon: AppIconName, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.floatingButton, { backgroundColor: withAlpha(colors.surface, 0.62) }]}
    >
      <AppIcon name={icon} size={22} color={colors.onSurface} />
    </Pressable>
  );

  return (
    <View pointerEvents="box-none" style={[styles.floatingHeader, { paddingTop: top }]}>
      <Animated.View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        style={[styles.floatingBar, { paddingTop: top, backgroundColor: colors.surface }, barStyle]}
      >
        <Text numberOfLines={1} style={[styles.floatingTitle, { color: colors.onSurface }]}>
          {title}
        </Text>
      </Animated.View>
      {button(t("common.back"), "arrow_back", onBack)}
      <View style={styles.floatingButtons}>
        {isSaved || isTracked
          ? button(
              alerts.isOn ? t("details.turnOffAlerts") : t("details.turnOnReleaseAlerts"),
              alerts.isOn ? "notifications_active" : "notifications_off",
              alerts.toggle,
            )
          : null}
        {button(t("details.share"), "share", onShare)}
      </View>
    </View>
  );
}

/** Lines standing in for text that is still loading. */
function TextSkeleton({ widths }: { widths: DimensionValue[] }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.skeleton} accessibilityLabel={t("details.loading")}>
      {widths.map((width, index) => (
        <View
          key={index}
          style={[styles.skeletonLine, { width, backgroundColor: colors.surfaceContainerHigh }]}
        />
      ))}
    </View>
  );
}

function CastSkeleton({ inset }: { inset: number }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.castSkeleton, { paddingHorizontal: inset }]} accessibilityLabel={t("details.loading")}>
      {[0, 1, 2, 3].map((index) => (
        <View key={index} style={[styles.castPhoto, { backgroundColor: colors.surfaceContainerHigh }]} />
      ))}
    </View>
  );
}

/** Genre names, from the details or, until those are here, from the ids a list row carries. */
function useGenres(type: MediaType, details: MediaDetails | undefined, preview: Preview | undefined) {
  const ids = preview?.genre_ids;
  const { data: all } = useQuery({ ...genresQueryOptions(type), enabled: !details && !!ids?.length });
  if (details) return details.genres ?? [];
  return all?.filter((genre) => ids?.includes(genre.id)) ?? [];
}

type Preview = MediaLike & { genre_ids?: number[]; vote_count?: number };

/** What we can show right away: a row from a list, or the saved copy in one of the lists. */
function usePreview(type: MediaType, id: number): Preview | undefined {
  const library = useLibrary();
  const [preview] = useState<Preview | undefined>(() => {
    const listed = findTitlePreview(type, id);
    if (listed) return listed;
    const saved = savedTitle(library, type, id);
    if (!saved) return undefined;
    const { title, poster_path, backdrop_path, release_date, vote_average } = saved;
    return {
      id,
      media_type: type,
      title,
      poster_path,
      backdrop_path,
      release_date: release_date ?? undefined,
      vote_average: vote_average ?? undefined,
    };
  });
  return preview;
}

/**
 * The poster's place in this screen. If a poster is flying in from a card, it
 * stays empty until that lands, and sends it back when the screen closes.
 */
function usePosterSlot(titleKey: string) {
  const slotRef = useRef<HostInstance>(null);
  const [flight] = useState(() => findIncomingFlight(titleKey));
  const flightId = flight?.id;
  const slotOpacity = flight?.slotOpacity;
  const inFlight = usePosterFlights((s) => s.flights.some((f) => f.id === flightId && f.phase === "opening"));
  const called = usePosterFlights((s) => !!flightId && !s.flights.some((f) => f.id === flightId));

  useEffect(() => {
    // Called off (this screen took too long): show our own poster after all.
    if (called) slotOpacity?.set(1);
  }, [called, slotOpacity]);

  /** Sends the poster back to its card, if it can. Calling it again does nothing. */
  const sendBack = useCallback(() => {
    if (!flightId) return false;
    const slot = measureView(slotRef.current);
    const visible = slot && slot.y + slot.height / 2 > TOP_BAR_HEIGHT;
    return returnPoster(flightId, visible ? slot : null);
  }, [flightId]);

  // Any other way out. A layout effect, because the poster can still be measured then.
  useLayoutEffect(() => () => void sendBack(), [sendBack]);

  const onLayout = () => {
    const slot = flightId ? measureView(slotRef.current) : null;
    if (flightId && slot) onSlotMeasured(flightId, slot);
  };
  const slotStyle = useAnimatedStyle(() => ({ opacity: slotOpacity ? slotOpacity.value : 1 }));
  return { slotRef, onLayout, slotStyle, cardUri: flight?.uri, inFlight, sendBack };
}

/**
 * One movie or show: backdrop, poster, facts, genres, overview, cast,
 * recommendations. Opens with whatever a list already told us about the title
 * and fills in the rest as it arrives.
 */
function MediaDetail({
  type,
  id,
  poster: slot,
  goBack,
}: {
  type: MediaType;
  id: number;
  poster: ReturnType<typeof usePosterSlot>;
  goBack: () => void;
}) {
  const { colors } = useAppTheme();
  const { details, isLoading, isLoadingError, error, retry } = useTitleDetails(type, id);
  const preview = usePreview(type, id);
  const genres = useGenres(type, details, preview);
  const { slotRef, onLayout, slotStyle, cardUri, inFlight } = slot;
  const media = details ?? preview;
  const { top } = useSafeAreaInsets();
  const { width, height, isTwoPane } = useWindowSize();
  // Equal halves on an unfolded phone, so that no text runs across the fold.
  const sideWidth = width < 1000 ? width / 2 : 380;
  const pictureHeight = backdropHeight(width, height);
  const turnedPicture = backdropHeight(height, width);
  const isUpright = height >= width;
  // The rows that scroll sideways run to the edge of the window, but start in line with the page.
  const inset = Math.max(0, (width - contentWidth.page.maxWidth) / 2) + PAGE_PADDING;
  const [sharing, setSharing] = useState(false);
  const { shareText } = useSettings();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  if (!media) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.surface }]}>
        <DetailHeader title={type === "movie" ? t("details.movie") : t("details.show")} onBack={goBack} />
        {isLoading && !isLoadingError ? (
          <LoadingScreen />
        ) : (
          <ErrorScreen error={error} onRetry={() => void retry()} />
        )}
      </View>
    );
  }

  const title = getDisplayTitle(media);
  const backdrop = getBackdropUrl(media.backdrop_path, "w1280");
  const poster = getPosterUrl(media.poster_path, "w342");
  const rating = formatRating(media.vote_average);
  const facts = [
    getReleaseYear(media),
    details && runtimeOf(details),
    details && seasonsOf(details),
    details?.status,
  ]
    .filter(Boolean)
    .join(" • ");
  const failed = !details && !!error && !isLoading;
  const pending = !details && !failed;
  const shareLink = () => {
    setSharing(false);
    // Rejects when the share sheet can't open; there is nothing to undo.
    Share.share({ message: `${title}\nhttps://www.themoviedb.org/${type}/${id}` }).catch(() => undefined);
  };

  return (
    <View style={[styles.flex, { backgroundColor: colors.surface }]}>
      <Animated.ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <TurnHeight
          upright={top + (isUpright ? pictureHeight : turnedPicture)}
          side={top + (isUpright ? turnedPicture : pictureHeight)}
          style={{ backgroundColor: colors.surfaceContainerHighest }}
        >
          {poster ? (
            // Already loaded for the card: gives the backdrop its colours until it arrives.
            <Image
              source={{ uri: cardUri ?? poster }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              blurRadius={24}
            />
          ) : null}
          {backdrop ? (
            <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} contentFit="cover" transition={350} />
          ) : null}
          {/* Another size needs a new drawing: this one keeps its first. */}
          <Svg key={`${width}/${height}`} style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <LinearGradient id="backdrop-fade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0.35" stopColor={colors.surface} stopOpacity={0} />
                <Stop offset="1" stopColor={colors.surface} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#backdrop-fade)" />
          </Svg>
        </TurnHeight>

        <View style={[contentWidth.page, styles.header]}>
          <Animated.View
            ref={slotRef}
            onLayout={onLayout}
            collapsable={false}
            style={[styles.poster, { backgroundColor: colors.surfaceContainerHighest }, slotStyle]}
          >
            {poster ? (
              <Image
                source={{ uri: poster }}
                placeholder={cardUri ? { uri: cardUri } : undefined}
                placeholderContentFit="cover"
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : (
              <AppIcon name={type === "movie" ? "movie" : "tv"} size={40} color={colors.onSurfaceVariant} />
            )}
          </Animated.View>
          <Animated.View entering={FadeInDown.duration(420).delay(120)} style={styles.headerText}>
            <Text style={[styles.title, { color: colors.onSurface }]}>{title}</Text>
            {details?.tagline ? (
              <Text style={[styles.tagline, { color: colors.onSurfaceVariant }]}>“{details.tagline}”</Text>
            ) : null}
            {facts ? <Text style={[styles.facts, { color: colors.onSurfaceVariant }]}>{facts}</Text> : null}
            {rating ? (
              <View style={[styles.ratingPill, { backgroundColor: colors.primaryContainer }]}>
                <AppIcon name="star" size={16} color={colors.onPrimaryContainer} />
                <Text style={[styles.ratingText, { color: colors.onPrimaryContainer }]}>{rating}</Text>
                {media.vote_count ? (
                  <Text style={{ color: colors.onPrimaryContainer, opacity: 0.8, fontSize: 12 }}>
                    {t("details.votes", { count: media.vote_count })}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </Animated.View>
        </View>

        <Animated.View
          entering={FadeInDown.duration(420).delay(200)}
          // Two columns, with what you can do on the right.
          style={[contentWidth.page, isTwoPane && styles.columns]}
        >
          <View style={isTwoPane && { width: sideWidth }}>
            <SaveButton media={{ ...media, media_type: type }} />
            {/* Storing the details is work too, so it waits for the poster to land. */}
            <ProgressSection type={type} id={id} details={inFlight ? undefined : details} />
          </View>
          <View style={isTwoPane && styles.main}>
            {genres.length > 0 ? (
              <View style={styles.section}>
                <GenreChips genres={genres} />
              </View>
            ) : null}
            {media.overview || pending ? (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>{t("details.overview")}</Text>
                {media.overview ? (
                  <Text style={[styles.overview, { color: colors.onSurfaceVariant }]}>{media.overview}</Text>
                ) : (
                  <TextSkeleton widths={["100%", "94%", "62%"]} />
                )}
              </View>
            ) : null}
          </View>
        </Animated.View>

        {/* The rest waits for the poster to land, so mounting it can't make the flight stutter. */}
        {inFlight ? null : failed ? (
          <View style={[contentWidth.page, styles.failed]}>
            <Text style={[styles.overview, { color: colors.onSurfaceVariant }]}>
              {t("details.couldntLoadDetails")}
            </Text>
            <ActionButton label={t("common.retry")} variant="tonal" onPress={() => void retry()} />
          </View>
        ) : (
          <Animated.View entering={FadeIn.duration(300)}>
            {pending || details?.credits?.cast?.length ? (
              <View style={styles.sectionFlush}>
                <Text style={[styles.sectionTitle, { paddingHorizontal: inset, color: colors.onSurface }]}>{t("details.cast")}</Text>
                {details ? <CastRow inset={inset} cast={details.credits?.cast ?? []} /> : <CastSkeleton inset={inset} />}
              </View>
            ) : null}

            <View style={styles.sectionFlush}>
              <Text style={[styles.sectionTitle, { paddingHorizontal: inset, color: colors.onSurface }]}>{t("details.moreLikeThis")}</Text>
              <Recommendations type={type} id={id} inset={inset} />
            </View>
          </Animated.View>
        )}
      </Animated.ScrollView>
      <FloatingHeader type={type} id={id} title={title} scrollY={scrollY} backdrop={pictureHeight} onBack={goBack} onShare={() => setSharing(true)} />
      {sharing ? (
        <ShareTitleDialog
          card={{
            title,
            tagline: details?.tagline || undefined,
            facts,
            rating,
            votes: media.vote_count,
            backdrop,
            poster: getPosterUrl(media.poster_path, "w500"),
            isMovie: type === "movie",
          }}
          message={fillShareText(shareText, { title, year: getReleaseYear(media), description: media.overview })}
          onShareLink={shareLink}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 4, zIndex: 1 },
  topBarButton: { width: 48, height: TOP_BAR_HEIGHT, alignItems: "center", justifyContent: "center" },
  topBarTitle: { flex: 1, fontSize: 22, lineHeight: 28, paddingRight: 12 },
  skeleton: { gap: 10, paddingTop: 4 },
  skeletonLine: { height: 12, borderRadius: 6 },
  castSkeleton: { flexDirection: "row", gap: 12, overflow: "hidden" },
  failed: { marginTop: 24, paddingHorizontal: 16, gap: 12, alignItems: "flex-start" },
  scroll: { paddingBottom: 48 },
  columns: { flexDirection: "row-reverse", alignItems: "flex-start" },
  main: { flex: 1 },
  floatingHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
  },
  floatingButton: {
    width: 40,
    height: 40,
    marginVertical: (TOP_BAR_HEIGHT - 40) / 2,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  floatingButtons: { flexDirection: "row", gap: 8 },
  floatingBar: { position: "absolute", top: 0, left: 0, right: 0 },
  floatingTitle: { fontSize: 20, lineHeight: TOP_BAR_HEIGHT, marginLeft: 60, marginRight: 108 },
  header: { flexDirection: "row", gap: 16, paddingHorizontal: 16, marginTop: -POSTER_OVERLAP },
  poster: {
    width: 116,
    height: 174,
    borderRadius: 16,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: { flex: 1, justifyContent: "flex-end", gap: 6, paddingTop: POSTER_OVERLAP },
  title: { fontSize: 22, fontWeight: "700", lineHeight: 28 },
  tagline: { fontSize: 13, fontStyle: "italic" },
  facts: { fontSize: 13 },
  ratingPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  ratingText: { fontSize: 15, fontWeight: "700" },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    marginTop: 20,
    marginHorizontal: 16,
    paddingHorizontal: 16,
    borderRadius: 24,
    overflow: "hidden",
  },
  saveLabel: { fontSize: 15, fontWeight: "600" },
  section: { paddingHorizontal: 16, marginTop: 20, gap: 8 },
  sectionFlush: { marginTop: 24, gap: 10 },
  sectionTitle: { fontSize: 18, fontWeight: "600" },
  overview: { fontSize: 15, lineHeight: 22 },
  muted: { fontSize: 14 },
  hList: { gap: 12 },
  recLoading: { paddingVertical: 24, alignItems: "center" },
  castItem: { width: 84, gap: 4 },
  castPhoto: {
    width: 84,
    height: 84,
    borderRadius: 42,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  castName: { fontSize: 13, fontWeight: "600" },
  castRole: { fontSize: 12 },
});
