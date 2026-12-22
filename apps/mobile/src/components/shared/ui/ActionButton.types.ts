export type ActionButtonVariant = "filled" | "tonal" | "outlined" | "text";

export interface ActionButtonProps {
  label: string;
  onPress: () => void;
  variant?: ActionButtonVariant;
  disabled?: boolean;
}
