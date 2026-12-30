import MaterialDesignIcons from "@react-native-vector-icons/material-design-icons";
import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { TabIcons } from "./tab-items";

const SIZE = 24;

/**
 * "calendar-month-outline", filled. The one in the font only has a filled strip at the top, which looks like
 * another outline beside the other tabs.
 */
const FILLED_CALENDAR = [
  "M19 4H18V2H16V4H8V2H6V4H5A2 2 0 0 0 3 6V20A2 2 0 0 0 5 22H19A2 2 0 0 0 21 20V6A2 2 0 0 0 19 4Z",
  // Cut out: the line below the top, and the days.
  "M5 8H19V9.5H5Z",
  "M7 12H9V14H7ZM11 12H13V14H11ZM15 12H17V14H15Z",
  "M7 16H9V18H7ZM11 16H13V18H11ZM15 16H17V18H15Z",
].join("");

/** Filled for the current tab, an outline for the others. The font of `AppIcon` doesn't have both of every icon. */
export function TabIcon({ icons, focused, color }: { icons: TabIcons; focused: boolean; color: ColorValue }) {
  if (focused && icons.filled === "calendar") {
    return (
      <Svg width={SIZE} height={SIZE} viewBox="0 0 24 24">
        <Path fill={color} fillRule="evenodd" d={FILLED_CALENDAR} />
      </Svg>
    );
  }
  return <MaterialDesignIcons name={focused ? icons.filled : icons.outline} size={SIZE} color={color} />;
}
