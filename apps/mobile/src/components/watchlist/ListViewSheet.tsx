import { FilterSheet } from "@/components/shared/ui/FilterSheet";
import type { WatchlistItem } from "@/data-access-layer/event-sourced/rows/watchlist-rows";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";
import { changedCount, DEFAULT_LIST_VIEW, LIST_SORTS, type ListView } from "./list-view-options";

const LAYOUTS = [
  { value: "list", label: "List" },
  { value: "grid", label: "Grid" },
] as const;

/** What to show of a list, in which order, and as rows or posters. */
export function ListViewSheet({
  items,
  view,
  onChange,
  orientation,
  onOrientationChange,
  onDismiss,
}: {
  items: WatchlistItem[];
  view: ListView;
  onChange: (change: Partial<ListView>) => void;
  orientation: ListOrientation;
  onOrientationChange: (orientation: ListOrientation) => void;
  onDismiss: () => void;
}) {
  const movies = items.filter((item) => item.media_type === "movie").length;
  const shows = [
    { value: "all", label: `All ${items.length}` },
    { value: "movie", label: `Movies ${movies}` },
    { value: "tv", label: `Shows ${items.length - movies}` },
  ] as const;
  return (
    <FilterSheet
      title="Filter list"
      sections={[
        {
          title: "Show",
          options: shows.map(({ value, label }) => ({
            key: value,
            label,
            selected: view.show === value,
            onPress: () => onChange({ show: value }),
          })),
        },
        {
          title: "Sort by",
          options: LIST_SORTS.map(({ value, label }) => ({
            key: value,
            label,
            selected: view.sort === value,
            onPress: () => onChange({ sort: value }),
          })),
        },
        {
          title: "Layout",
          options: LAYOUTS.map(({ value, label }) => ({
            key: value,
            label,
            selected: orientation === value,
            onPress: () => onOrientationChange(value),
          })),
        },
      ]}
      canReset={changedCount(view) > 0}
      onReset={() => onChange(DEFAULT_LIST_VIEW)}
      onDismiss={onDismiss}
    />
  );
}
