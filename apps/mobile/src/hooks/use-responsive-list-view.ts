import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";
import { PixelRatio } from "react-native";
import type { GridLayout } from "@/components/shared/ui/GridList";
import { cardHeight } from "@/components/tmdb/card-height";
import { useWindowSize } from "./use-window-size";

export type ListOrientation = "grid" | "list";

export type PosterSize = "w342" | "w500";

/** The smallest image that is sharp at this width. */
const posterSizeFor = (width: number): PosterSize =>
  PixelRatio.getPixelSizeForLayoutSize(width) > 400 ? "w500" : "w342";

/** A list of poster cards. */
export interface PosterLayout extends GridLayout {
  posterSize: PosterSize;
}

interface Options {
  /** Storage key for the persisted grid/list choice. */
  key: string;
  /** Minimum poster card width in dp. */
  minItemWidth?: number;
  maxColumns?: number;
  /** Horizontal padding of the list container (both sides together). */
  horizontalPadding?: number;
  /** Gap between columns. */
  gap?: number;
  /** Until someone chooses. */
  initial?: ListOrientation;
}

/**
 * Responsive columns plus a persisted grid/list toggle (ported from moots'
 * useWebCompatibleListView). Columns follow the window width, so rotation and
 * foldables/tablets reflow without extra code.
 */
export function useResponsiveListView({
  key,
  minItemWidth = 150,
  maxColumns = 6,
  horizontalPadding = 24,
  gap = 12,
  initial = "grid",
}: Options) {
  const storageKey = `listview_${key}`;
  const { width, fontScale, isWide } = useWindowSize();
  const [orientation, setOrientationState] = useState<ListOrientation>(initial);
  const [isLoadingOrientation, setIsLoadingOrientation] = useState(true);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(storageKey)
      .then((stored) => {
        if (!cancelled && (stored === "grid" || stored === "list")) setOrientationState(stored);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setIsLoadingOrientation(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storageKey]);

  const setOrientation = useCallback(
    (next: ListOrientation) => {
      setOrientationState(next);
      AsyncStorage.setItem(storageKey, next).catch(() => undefined);
    },
    [storageKey],
  );

  const available = width - horizontalPadding;
  const gridColumns = Math.max(2, Math.min(maxColumns, Math.floor((available + gap) / (minItemWidth + gap))));
  // List mode: one column on phones, two on wide screens.
  const columns = orientation === "grid" ? gridColumns : isWide ? 2 : 1;
  const itemWidth = (available - gap * (columns - 1)) / columns;

  return {
    orientation,
    setOrientation,
    toggleOrientation: () => setOrientation(orientation === "grid" ? "list" : "grid"),
    columns,
    posterSize: posterSizeFor(itemWidth),
    itemHeight: cardHeight(orientation, itemWidth, fontScale),
    placeholder:
      orientation === "grid" ? { minWidth: minItemWidth, gap, textHeight: cardHeight("grid", 0, fontScale) } : undefined,
    gap,
    isLoadingOrientation,
  };
}
