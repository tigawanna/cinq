import MaterialIcons from "@react-native-vector-icons/material-icons";
import type { ColorValue } from "react-native";
import { vectorIconNames, type AppIconName } from "./app-icons";

/** RN icon (vector font). Compose code uses `composeIcons` with `<Icon>` instead. */
export function AppIcon({
  name,
  size = 24,
  color,
}: {
  name: AppIconName;
  size?: number;
  color?: ColorValue;
}) {
  return <MaterialIcons name={vectorIconNames[name]} size={size} color={color} />;
}
