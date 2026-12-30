import { expect, it } from "vite-plus/test";
import { nowWatchingText } from "@/components/tmdb/share/share-text";

it("starts with the hashtag, and names the title and its year", () => {
  expect(nowWatchingText("Eternal Sunshine of the Spotless Mind", "2004")).toBe(
    "#nw Now watching Eternal Sunshine of the Spotless Mind (2004)",
  );
});

it("leaves the year out when it isn't known", () => {
  expect(nowWatchingText("Untitled")).toBe("#nw Now watching Untitled");
});
