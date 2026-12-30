import { FilterSheet } from "@/components/shared/ui/FilterSheet";
import type { WatchlistItem } from "@/data-access-layer/library/lists";
import type { ListOrientation } from "@/hooks/use-responsive-list-view";
import { t } from "@/locales/text";
import { changedCount, DEFAULT_LIST_VIEW, LIST_SORTS, type ListView } from "./list-view-options";

const LAYOUTS = [
  { value: "list", label: t("lists.list") },
  { value: "grid", label: t("lists.grid") },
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
    { value: "all", label: t("filters.all", { number: items.length }) },
    { value: "movie", label: t("filters.movies", { number: movies }) },
    { value: "tv", label: t("filters.shows", { number: items.length - movies }) },
  ] as const;
  return (
    <FilterSheet
      title={t("lists.filterList")}
      sections={[
        {
          title: t("lists.show"),
          options: shows.map(({ value, label }) => ({
            key: value,
            label,
            selected: view.show === value,
            onPress: () => onChange({ show: value }),
          })),
        },
        {
          title: t("common.sortBy"),
          options: LIST_SORTS.map(({ value, label }) => ({
            key: value,
            label,
            selected: view.sort === value,
            onPress: () => onChange({ sort: value }),
          })),
        },
        {
          title: t("lists.layout"),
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
