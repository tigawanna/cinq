import type { LegendListRef } from "@legendapp/list/react-native";
import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

/** Right after a turn the list still reports where it was. */
const SETTLE_TIME = 700;

interface Place {
  /** Of the item at the top. */
  key: string;
  /** How much of its row is out of view: 0 to 1. */
  hidden: number;
}

/**
 * Keeps the item at the top of a grid there when the number of columns changes.
 *
 * Legend List has `maintainVisibleContentPosition` for this, but with several columns it sometimes skips a
 * turn, and Android cuts its correction off at the old length of the list. As all rows are equally high,
 * going to the item ourselves is exact.
 */
export function useKeepPlace(listRef: RefObject<LegendListRef | null>, columns: number, rowLength: number) {
  const place = useRef<Place | null>(null);
  const settledAt = useRef(0);
  const isWaiting = useRef(false);
  const isHidden = useRef(false);

  const restore = useCallback(() => {
    const index = place.current ? listRef.current?.getState().indexByKey(place.current.key) : undefined;
    if (!place.current || index === undefined) return;
    void listRef.current?.scrollToIndex({ index, viewOffset: -place.current.hidden * rowLength, animated: false });
  }, [listRef, rowLength]);

  const shown = useRef({ columns, rowLength });
  useLayoutEffect(() => {
    if (shown.current.columns === columns && shown.current.rowLength === rowLength) return;
    shown.current = { columns, rowLength };
    settledAt.current = Date.now() + SETTLE_TIME;
    isWaiting.current = true;
    restore();
  }, [columns, rowLength, restore]);

  // In a hidden tab the list has no size, and loses its place when the phone is turned meanwhile. React stops the
  // effects of a hidden tab, and starts them again when it is opened.
  const restoreLatest = useRef(restore);
  useLayoutEffect(() => {
    restoreLatest.current = restore;
  }, [restore]);
  useLayoutEffect(() => {
    if (isHidden.current) {
      isHidden.current = false;
      settledAt.current = Date.now() + SETTLE_TIME;
      isWaiting.current = true;
      restoreLatest.current();
    }
    return () => {
      isHidden.current = true;
    };
  }, []);

  /** Near the end of a list that became longer, the place is only there now. */
  const onContentSizeChange = useCallback(() => {
    if (!isWaiting.current) return;
    isWaiting.current = false;
    restore();
  }, [restore]);

  const report = useCallback(() => {
    if (isHidden.current || Date.now() < settledAt.current) return;
    const list = listRef.current;
    const first = list?.anchorVisibleContent({ hold: false });
    // Nothing is out of view at the start, and there the start is what to keep.
    if (!list || !first || first.offset <= 0) {
      place.current = null;
      return;
    }
    const { indexByKey } = list.getState();
    const row = (key: string) => Math.floor((indexByKey(key) ?? -columns) / columns);
    // The same item as long as it is in the top row, or many turns would creep towards the start.
    const key = place.current && row(place.current.key) === row(first.key) ? place.current.key : first.key;
    place.current = { key, hidden: Math.min(1, first.offset / rowLength) };
  }, [listRef, columns, rowLength]);

  return { report, onContentSizeChange };
}
