import type { ListOrientation } from "@/hooks/use-responsive-list-view";

/** Line heights of a card's text, which its height is calculated from. */
export const CARD_LINES = { gridTitle: 18, listTitle: 21, meta: 16, overview: 18 } as const;
export const LIST_POSTER_HEIGHT = 126;

/**
 * The height of a MediaCard. Always with room for a title of two lines, so all rows of a list are
 * equally high and a place in it can be calculated.
 */
export function cardHeight(orientation: ListOrientation, width: number, fontScale: number): number {
  const { gridTitle, listTitle, meta, overview } = CARD_LINES;
  if (orientation === "grid") return Math.ceil(width * 1.5 + 12 + (gridTitle * 2 + meta) * fontScale);
  return Math.ceil(20 + Math.max(LIST_POSTER_HEIGHT, 16 + (listTitle * 2 + meta + overview * 3) * fontScale));
}
