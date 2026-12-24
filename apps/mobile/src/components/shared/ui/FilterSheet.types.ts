export interface FilterOption {
  key: string | number;
  label: string;
  selected: boolean;
  onPress: () => void;
}

export interface FilterSection {
  title: string;
  options: FilterOption[];
  /** For many options: two lines that scroll sideways together. */
  inTwoRows?: boolean;
  /** Its options are still coming, or couldn't be loaded. */
  state?: "loading" | "error";
}

export interface FilterSheetProps {
  title: string;
  sections: FilterSection[];
  canReset: boolean;
  onReset: () => void;
  onDismiss: () => void;
}

export function toRows({ options, inTwoRows }: FilterSection): FilterOption[][] {
  if (!inTwoRows) return [options];
  const half = Math.ceil(options.length / 2);
  return [options.slice(0, half), options.slice(half)];
}
