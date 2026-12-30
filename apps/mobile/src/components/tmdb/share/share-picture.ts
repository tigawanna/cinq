import type { HostInstance } from "react-native";
import { t } from "@/locales/text";

/** Pixels. Square, so no app crops it. */
const PICTURE_SIZE = 1080;

/** A picture of the view, as a data URI. */
export async function takePicture(view: HostInstance): Promise<string> {
  // Loaded here, so that an app built before it had this package only fails when you share.
  const { captureRef } = await import("react-native-view-shot");
  return captureRef(view, {
    format: "jpg",
    quality: 0.92,
    width: PICTURE_SIZE,
    height: PICTURE_SIZE,
    sizeUnit: "px",
    // Not a file: it may be put in the external cache, which react-native-share can't share from.
    result: "data-uri",
  });
}

/** Opens the share sheet with the picture and the text together. Resolves when it closes, also without sharing. */
export async function sharePicture(picture: string, message: string): Promise<void> {
  const { default: Share } = await import("react-native-share");
  await Share.open({
    url: picture,
    type: "image/jpeg",
    filename: "cinq-now-watching",
    useInternalStorage: true,
    message,
    title: t("share.share"),
    failOnCancel: false,
  });
}
