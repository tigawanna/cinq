import { DropdownMenu, DropdownMenuItem, Icon, IconButton, Text } from "@expo/ui/jetpack-compose";
import { useState } from "react";
import { composeIcons } from "@/components/shared/icons/app-icons";
import { AppHost } from "@/components/shared/ui/AppHost";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import type { OverflowMenuProps } from "./OverflowMenu.types";

/** A ⋮ button with a Material 3 dropdown menu. */
export function OverflowMenu({ label, items }: OverflowMenuProps) {
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const close = () => setExpanded(false);

  return (
    <AppHost matchContents>
      <DropdownMenu expanded={expanded} onDismissRequest={close} color={colors.surfaceContainerHigh}>
        <DropdownMenu.Trigger>
          <IconButton onClick={() => setExpanded(true)}>
            <Icon source={composeIcons.more_vert} size={24} tint={colors.onSurface} contentDescription={label} />
          </IconButton>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          {items.map((item) => (
            <DropdownMenuItem
              key={item.label}
              onClick={() => {
                close();
                item.onPress();
              }}
            >
              <DropdownMenuItem.LeadingIcon>
                <Icon
                  source={composeIcons[item.icon]}
                  size={22}
                  tint={item.destructive ? colors.error : colors.onSurfaceVariant}
                />
              </DropdownMenuItem.LeadingIcon>
              <DropdownMenuItem.Text>
                <Text color={item.destructive ? colors.error : colors.onSurface}>{item.label}</Text>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
          ))}
        </DropdownMenu.Items>
      </DropdownMenu>
    </AppHost>
  );
}
