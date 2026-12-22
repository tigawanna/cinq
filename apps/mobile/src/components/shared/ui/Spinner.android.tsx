import { AppHost } from "@/components/shared/ui/AppHost";
import { LoadingIndicator } from "@expo/ui/jetpack-compose";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import type { SpinnerProps } from "./Spinner.types";

/** Material 3 Expressive morphing-shape loading indicator. */
export function Spinner({ color }: SpinnerProps) {
  const { colors } = useAppTheme();
  return (
    <AppHost matchContents>
      <LoadingIndicator color={color ?? colors.primary} />
    </AppHost>
  );
}
