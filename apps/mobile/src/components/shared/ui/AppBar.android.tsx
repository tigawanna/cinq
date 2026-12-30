import { AppHost } from "@/components/shared/ui/AppHost";
import { Icon, IconButton, Text, TopAppBar } from "@expo/ui/jetpack-compose";
import { composeIcons } from "@/components/shared/icons/app-icons";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";
import type { AppBarProps } from "./AppBar.types";

/** Material 3 small top app bar with a back arrow. Handles the status bar inset itself. */
export function AppBar({ title, onBack }: AppBarProps) {
  const { colors } = useAppTheme();
  return (
    <AppHost matchContents={{ vertical: true }} style={{ width: "100%" }}>
      <TopAppBar colors={{ containerColor: colors.surface, titleContentColor: colors.onSurface }}>
        {onBack ? (
          <TopAppBar.NavigationIcon>
            <IconButton onClick={onBack}>
              <Icon source={composeIcons.arrow_back} size={24} contentDescription={t("common.back")} />
            </IconButton>
          </TopAppBar.NavigationIcon>
        ) : null}
        <TopAppBar.Title>
          <Text maxLines={1} overflow="ellipsis" style={{ typography: "titleLarge" }}>
            {title}
          </Text>
        </TopAppBar.Title>
      </TopAppBar>
    </AppHost>
  );
}
