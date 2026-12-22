import { ActivityIndicator } from "react-native";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import type { SpinnerProps } from "./Spinner.types";

export function Spinner({ color, size = "large" }: SpinnerProps) {
  const { colors } = useAppTheme();
  return <ActivityIndicator size={size} color={color ?? colors.primary} />;
}
