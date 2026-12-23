import type { StyleProp, ViewStyle } from "react-native";
import { MEDIA_TABS } from "@/components/discover/DiscoverHeader.types";
import type { MediaType } from "@cinq/tmdb";
import { SegmentedSwitch } from "./SegmentedSwitch";

/** Movies / Shows switch: a pill that springs between the two. */
export function MediaTypeTabs({
  value,
  onChange,
  style,
}: {
  value: MediaType;
  onChange: (type: MediaType) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return <SegmentedSwitch options={MEDIA_TABS} value={value} onChange={onChange} style={[{ width: 248 }, style]} />;
}
