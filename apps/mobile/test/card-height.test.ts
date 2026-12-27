import { expect, it } from "vite-plus/test";
import { cardHeight } from "@/components/tmdb/card-height";

it("gives cards room for their text at every font size", () => {
  expect(cardHeight("grid", 100, 1)).toBe(214);
  expect(cardHeight("grid", 100, 2)).toBe(266);
  expect(cardHeight("list", 400, 1)).toBeGreaterThanOrEqual(146);
  // The width of the window doesn't matter for a row.
  expect(cardHeight("list", 400, 1)).toBe(cardHeight("list", 900, 1));
});
