import { LegendList, type LegendListProps, type LegendListRef } from "@legendapp/list/react-native";
import { useCallback, useImperativeHandle, useMemo, useRef, type ReactElement, type Ref } from "react";
import { View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import type { PlaceholderShape } from "./PlaceholderCards";
import { TurnCover } from "./TurnCover";
import { useKeepPlace } from "./use-keep-place";

export interface GridLayout {
  columns: number;
  /** All items are equally high. */
  itemHeight: number;
  gap: number;
  /** What stands in for the items during a turn. By default plain cards, two in a row where that fits. */
  placeholder?: PlaceholderShape;
}

export type GridListRef = Pick<LegendListRef, "scrollToOffset">;

interface GridListProps<Item>
  extends Pick<
    LegendListProps<Item>,
    | "contentContainerStyle"
    | "keyboardDismissMode"
    | "keyboardShouldPersistTaps"
    | "onEndReached"
    | "onEndReachedThreshold"
    | "onScroll"
    | "refreshControl"
    | "showsVerticalScrollIndicator"
  > {
  data: Item[];
  keyExtractor: (item: Item) => string;
  /** Another function draws every item again, so keep it the same between renders. */
  renderItem: (item: Item) => ReactElement;
  layout: GridLayout;
  /** Rows of another key start at the top. */
  startKey?: string;
  /** The items in view, once they have been there for a moment. Keep it the same between renders. */
  onRest?: (items: Item[]) => void;
  ListHeaderComponent?: ReactElement;
  ListFooterComponent?: ReactElement;
  ListEmptyComponent?: ReactElement;
  ref?: Ref<GridListRef>;
}

/** Two of these and their gap fit from 840 dp on, where lists get their second column. */
const HALF_WIDE = 402;

const REST = { itemVisiblePercentThreshold: 10, minimumViewTime: 700 };

/**
 * A list with as many columns as fit. It is a Legend List because that moves the items it already has when
 * the number of columns changes. A FlatList has to start over, so that turning or unfolding the phone drew
 * every poster again, from grey.
 */
export function GridList<Item>({
  layout: { columns, itemHeight, gap, placeholder },
  startKey,
  renderItem,
  onRest,
  onScroll,
  contentContainerStyle,
  ListHeaderComponent,
  ListFooterComponent,
  ref,
  ...list
}: GridListProps<Item>) {
  // Half a gap on both sides of an item, and the list as much wider, so that the outer items end at its padding.
  const side = gap / 2;
  const length = itemHeight + gap;
  const cell = useMemo(() => ({ paddingHorizontal: side, paddingBottom: gap, height: length }), [side, gap, length]);
  const renderCell = useCallback(
    ({ item }: { item: Item }) => <View style={cell}>{renderItem(item)}</View>,
    [cell, renderItem],
  );
  const getLength = useCallback(() => length, [length]);
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: { item: Item }[] }) => onRest?.(viewableItems.map(({ item }) => item)),
    [onRest],
  );

  const listRef = useRef<LegendListRef>(null);
  useImperativeHandle(ref, () => ({ scrollToOffset: async (to) => listRef.current?.scrollToOffset(to) }), []);
  const { report, onContentSizeChange } = useKeepPlace(listRef, columns, length);
  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    report();
    onScroll?.(event);
  };

  return (
    <View style={{ flex: 1 }}>
      <LegendList
        key={startKey}
        ref={listRef}
        onContentSizeChange={onContentSizeChange}
        onScroll={handleScroll}
        {...list}
        // Known beforehand, and needed at once: Android can't scroll to a place that isn't there yet.
        contentContainerStyle={[contentContainerStyle, { minHeight: Math.ceil(list.data.length / columns) * length }]}
        renderItem={renderCell}
        // Draws the items again when they look different or have another height.
        extraData={renderCell}
        // Smoother: a card that scrolls out of view is used for the next title. So an item keeps no state of its own.
        recycleItems
        numColumns={columns}
        getFixedItemSize={getLength}
        estimatedItemSize={length}
        // Far enough ahead that the posters are there before you are.
        drawDistance={800}
        viewabilityConfig={REST}
        onViewableItemsChanged={onViewableItemsChanged}
        style={{ marginHorizontal: -side }}
        ListHeaderComponent={
          ListHeaderComponent ? (
            <View style={{ paddingHorizontal: side, paddingBottom: gap }}>{ListHeaderComponent}</View>
          ) : undefined
        }
        ListFooterComponent={
          ListFooterComponent ? <View style={{ paddingHorizontal: side }}>{ListFooterComponent}</View> : undefined
        }
      />
      <TurnCover shape={placeholder ?? { minWidth: HALF_WIDE, gap, height: itemHeight }} />
    </View>
  );
}
