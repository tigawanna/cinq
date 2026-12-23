import { useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import { Menu } from "react-native-paper";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import type { OverflowMenuProps } from "./OverflowMenu.types";

/** iOS/web fallback for the ⋮ menu. */
export function OverflowMenu({ label, items }: OverflowMenuProps) {
  const { colors } = useAppTheme();
  const [visible, setVisible] = useState(false);
  const close = () => setVisible(false);

  return (
    <Menu
      visible={visible}
      onDismiss={close}
      contentStyle={{ backgroundColor: colors.surfaceContainerHigh }}
      anchor={
        <Pressable
          onPress={() => setVisible(true)}
          accessibilityRole="button"
          accessibilityLabel={label}
          style={styles.button}
        >
          <AppIcon name="more_vert" size={24} color={colors.onSurface} />
        </Pressable>
      }
    >
      {items.map((item) => {
        const color = item.destructive ? colors.error : colors.onSurface;
        return (
          <Menu.Item
            key={item.label}
            title={item.label}
            titleStyle={{ color }}
            leadingIcon={({ size }) => <AppIcon name={item.icon} size={size} color={color} />}
            onPress={() => {
              close();
              item.onPress();
            }}
          />
        );
      })}
    </Menu>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
});
