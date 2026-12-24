import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";

/** Round tick for "watched". `label` says what it is for, such as "S1 E3 watched". */
export function TickButton({
  isOn,
  label,
  onPress,
  disabled,
}: {
  isOn: boolean;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      hitSlop={6}
      disabled={disabled}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isOn, disabled }}
      accessibilityLabel={label}
      android_ripple={{ color: withAlpha(colors.primary, 0.2), borderless: true, radius: 24 }}
      style={disabled && styles.disabled}
    >
      {/* Inside, because Android draws a borderless ripple instead of the button's own border. */}
      <View
        style={[
          styles.circle,
          isOn
            ? { backgroundColor: colors.primary, borderColor: colors.primary }
            : { borderColor: colors.outline },
        ]}
      >
        <AppIcon name="check" size={20} color={isOn ? colors.onPrimary : colors.outline} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
});
