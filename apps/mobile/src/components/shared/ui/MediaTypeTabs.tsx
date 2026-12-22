import type { StyleProp, ViewStyle } from "react-native";
import { MEDIA_TABS } from "@/components/discover/DiscoverHeader.types";
import type { MediaType } from "@/data-access-layer/tmdb/types";
import { SegmentedSwitch } from "./SegmentedSwitch";

/** Movies / Shows switch: a pill that springs between the two, shared by Discover and Collection. */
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
