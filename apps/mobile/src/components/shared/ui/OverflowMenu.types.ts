import type { ComposeIconName } from "@/components/shared/icons/app-icons";

export interface OverflowMenuProps {
  /** Read out for the ⋮ button. */
  label: string;
  items: { label: string; icon: ComposeIconName; destructive?: boolean; onPress: () => void }[];
}
