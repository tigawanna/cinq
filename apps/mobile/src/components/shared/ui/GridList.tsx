import { useState, type Ref } from "react";
import { FlatList, type FlatListProps, type ListViewToken } from "react-native";
import { createListPlace, type ListPlace } from "./list-place";

export interface GridLayout {
  columns: number;
  /** Every item has exactly this height, so that a place in the list can be calculated. */
  itemHeight: number;
  gap: number;
}

type GridListProps<Item> = Omit<
  FlatListProps<Item>,
  "numColumns" | "columnWrapperStyle" | "getItemLayout" | "initialScrollIndex" | "removeClippedSubviews" | "data"
> & {
  data: Item[];
  layout: GridLayout;
  /** Rows of another key start at the top. */
  startKey?: string;
  ref?: Ref<FlatList<Item>>;
};

/**
 * A list with as many columns as fit. Another window size needs a new FlatList, and that one starts
 * at the item you were at: turning or unfolding the phone must not lose your place.
 */
export function GridList<Item>(props: GridListProps<Item>) {
  const [place] = useState(createListPlace);
  const { layout, startKey = "" } = props;
  return <Grid key={`${startKey}/${layout.columns}/${layout.itemHeight}`} {...props} place={place} startKey={startKey} />;
}

function Grid<Item>({
  layout: { columns, itemHeight, gap },
  startKey,
  place,
  data,
  onViewableItemsChanged,
  viewabilityConfig,
  contentContainerStyle,
  ...list
}: GridListProps<Item> & { startKey: string; place: ListPlace }) {
  const [firstRow] = useState(() => Math.floor(place.start(startKey, data.length) / columns));
  // FlatList doesn't allow these to change.
  const [viewability] = useState(() => {
    const pairs = [
      {
        onViewableItemsChanged: ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
          const index = viewableItems[0]?.index;
          if (index != null) place.report(startKey, index, columns);
        },
        viewabilityConfig: { itemVisiblePercentThreshold: 50 },
      },
    ];
    return onViewableItemsChanged && viewabilityConfig
      ? [...pairs, { onViewableItemsChanged, viewabilityConfig }]
      : pairs;
  });
  const rowLength = itemHeight + gap;
  return (
    <FlatList
      {...list}
      data={data}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? { gap } : undefined}
      contentContainerStyle={[contentContainerStyle, { gap }]}
      // A header is not counted, so with one the list starts that much higher.
      getItemLayout={(_, row) => ({ index: row, length: rowLength, offset: rowLength * row + gap })}
      initialScrollIndex={firstRow > 0 ? firstRow : undefined}
      viewabilityConfigCallbackPairs={viewability}
      // On by default on Android. After a change of display it once left Discover empty, with its rows there.
      removeClippedSubviews={false}
    />
  );
}
