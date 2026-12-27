import { describe, expect, it } from "vite-plus/test";
import { cardHeight } from "@/components/tmdb/card-height";
import { createListPlace } from "@/components/shared/ui/list-place";

describe("the place in a list when the window changes", () => {
  it("starts a new list at the item that was on top", () => {
    const place = createListPlace();
    expect(place.start("a", 100, 0)).toBe(0);
    place.report("a", 40, 2, 1000);
    expect(place.start("a", 100, 2000)).toBe(40);
  });

  it("ignores the top rows a new list shows before it has scrolled", () => {
    const place = createListPlace();
    place.start("a", 100, 0);
    place.report("a", 40, 2, 1000);
    place.start("a", 100, 2000);
    place.report("a", 0, 4, 2100);
    expect(place.start("a", 100, 2200)).toBe(40);
    // Later on, the top is really the top.
    place.report("a", 0, 4, 9000);
    expect(place.start("a", 100, 9100)).toBe(0);
  });

  it("doesn't creep up when the phone is folded and unfolded", () => {
    const place = createListPlace();
    place.start("a", 100, 0);
    place.report("a", 42, 2, 1000);
    for (let turn = 1; turn < 10; turn++) {
      const columns = turn % 2 ? 5 : 2;
      const first = place.start("a", 100, turn * 2000);
      place.report("a", Math.floor(first / columns) * columns, columns, turn * 2000 + 1000);
    }
    expect(place.start("a", 100, 99_000)).toBe(42);
  });

  it("starts other rows at the top, and stays inside a shorter list", () => {
    const place = createListPlace();
    place.start("a", 100, 0);
    place.report("a", 40, 2, 1000);
    expect(place.start("a", 10, 2000)).toBe(9);
    expect(place.start("b", 100, 3000)).toBe(0);
    place.report("a", 40, 2, 4000);
    expect(place.start("b", 100, 5000)).toBe(0);
  });
});

it("gives cards room for their text at every font size", () => {
  expect(cardHeight("grid", 100, 1)).toBe(214);
  expect(cardHeight("grid", 100, 2)).toBe(266);
  expect(cardHeight("list", 400, 1)).toBeGreaterThanOrEqual(146);
  // The width of the window doesn't matter for a row.
  expect(cardHeight("list", 400, 1)).toBe(cardHeight("list", 900, 1));
});
