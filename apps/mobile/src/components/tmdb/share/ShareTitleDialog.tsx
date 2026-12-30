import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { StyleSheet, Text, View, type HostInstance } from "react-native";
import { Button, Dialog, Portal } from "react-native-paper";
import { AppDialog } from "@/components/shared/ui/AppDialog";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useWindowSize } from "@/hooks/use-window-size";
import { t } from "@/locales/text";
import { SHARE_CARD_SIZE, ShareCard, type ShareCardTitle } from "./ShareCard";
import { sharePicture, takePicture } from "./share-picture";

/** The dialog's margins and padding beside the card. */
const BESIDE = 100;
/** Its heading, text and buttons, with room above and below. */
const AROUND = 270;

/** Shows the picture first, then opens the share sheet with it and the text. */
export function ShareTitleDialog({
  card,
  message,
  onShareLink,
  onClose,
}: {
  card: ShareCardTitle;
  message: string;
  onShareLink: () => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const { width, height } = useWindowSize();
  const cardRef = useRef<HostInstance>(null);
  const [ready, setReady] = useState<string[]>([]);
  const isReady = [card.backdrop, card.poster].every((uri) => !uri || ready.includes(uri));
  const size = Math.max(140, Math.min(SHARE_CARD_SIZE, width - BESIDE, height - AROUND));

  const { mutate: share, isPending, isError } = useMutation({
    mutationFn: async () => {
      if (!cardRef.current) throw new Error("The card isn't on the screen.");
      await sharePicture(await takePicture(cardRef.current), message);
    },
    // Also without a connection: the picture is made on the phone.
    networkMode: "always",
    onSuccess: onClose,
  });

  return (
    <Portal>
      <AppDialog visible onDismiss={onClose} style={{ backgroundColor: colors.surfaceContainerHigh }}>
        <Dialog.Title>{t("share.share")}</Dialog.Title>
        <Dialog.Content style={styles.content}>
          <View style={[styles.preview, { width: size, height: size }]}>
            {/* Only looks smaller: the picture is taken of the card at its own size. */}
            <View style={[styles.fullSize, { transform: [{ scale: size / SHARE_CARD_SIZE }] }]}>
              <ShareCard
                ref={cardRef}
                {...card}
                onPictureReady={(uri) => setReady((uris) => (uris.includes(uri) ? uris : [...uris, uri]))}
              />
            </View>
          </View>
          <Text numberOfLines={5} style={[styles.message, { color: isError ? colors.error : colors.onSurfaceVariant }]}>
            {isError ? t("share.couldntShare") : message}
          </Text>
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onShareLink}>{t("share.linkOnly")}</Button>
          <Button disabled={!isReady || isPending} onPress={() => share()}>
            {t("share.share")}
          </Button>
        </Dialog.Actions>
      </AppDialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: "center", gap: 12 },
  preview: { borderRadius: 16, overflow: "hidden" },
  fullSize: { width: SHARE_CARD_SIZE, height: SHARE_CARD_SIZE, transformOrigin: "top left" },
  message: { alignSelf: "stretch", fontSize: 14, lineHeight: 20 },
});
