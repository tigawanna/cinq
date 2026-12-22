import { Host, type HostProps } from "@expo/ui/jetpack-compose";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/**
 * Expo UI `<Host>` themed from the app's palette source (wallpaper, accent
 * seed or the Cinq brand theme), so Compose draws with exactly the colours
 * RN views get from `useAppTheme()`. Use it instead of `Host` everywhere.
 * Android-only: import it from `.android.tsx` files.
 */
export function AppHost(props: HostProps) {
  const { host } = useAppTheme();
  return <Host {...host} {...props} />;
}
