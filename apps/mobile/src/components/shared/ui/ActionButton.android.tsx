import { AppHost } from "@/components/shared/ui/AppHost";
import {
  Button,
  FilledTonalButton,
  OutlinedButton,
  Text,
  TextButton,
} from "@expo/ui/jetpack-compose";
import type { ActionButtonProps } from "./ActionButton.types";

const BUTTONS = {
  filled: Button,
  tonal: FilledTonalButton,
  outlined: OutlinedButton,
  text: TextButton,
} as const;

/** A Compose Material 3 button sized to its content. */
export function ActionButton({ label, onPress, variant = "filled", disabled }: ActionButtonProps) {
  const Component = BUTTONS[variant];
  return (
    <AppHost matchContents>
      <Component onClick={onPress} enabled={!disabled}>
        <Text>{label}</Text>
      </Component>
    </AppHost>
  );
}
