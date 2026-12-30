import { useRef } from "react";
import { Pressable, StyleSheet, type HostInstance, type StyleProp, type ViewStyle } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { measureView } from "@/components/shared/transitions/poster-flight";
import { useSavedIn } from "@/data-access-layer/library/saved-titles";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";
import { getDisplayTitle, type MediaLike } from "@/types/unified-media";
import { useQuickAdd } from "./quick-add-store";

/** Round bookmark for a poster: filled when the title is in any list. Opens quick-add. */
export function BookmarkButton({ media, style }: { media: MediaLike; style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  const ref = useRef<HostInstance>(null);
  const saved = useSavedIn(media.media_type, media.id).length > 0;
  const pickLists = useQuickAdd((s) => s.pickLists);

  return (
    <Pressable
      ref={ref}
      hitSlop={8}
      onPress={() => {
        const anchor = measureView(ref.current);
        if (anchor) pickLists(media, anchor);
      }}
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={
        saved
          ? t("lists.changeListsFor", { title: getDisplayTitle(media) })
          : t("lists.addTitle", { title: getDisplayTitle(media) })
      }
      style={[
        styles.button,
        { backgroundColor: saved ? colors.primary : withAlpha(colors.surfaceContainerHighest, 0.92) },
        style,
      ]}
    >
      <AppIcon
        name={saved ? "bookmark" : "bookmark_add"}
        size={18}
        color={saved ? colors.onPrimary : colors.onSurface}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
});
