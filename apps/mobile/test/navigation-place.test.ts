import { describe, expect, it } from "vite-plus/test";
import { navigationPlace } from "@/components/shared/ui/navigation-place";

describe("navigationPlace", () => {
  it.each([
    ["a phone", 411, 914, "bottom"],
    ["a phone on its side", 914, 411, "bottom"],
    ["an unfolded phone", 852, 883, "bottom"],
    ["an unfolded phone on its side", 883, 852, "bottom"],
    ["a small tablet upright", 601, 961, "bottom"],
    ["a large tablet upright", 900, 1280, "bottom"],
    ["a small tablet on its side", 961, 601, "strip"],
    ["a 4:3 tablet on its side", 1024, 768, "strip"],
    ["a large tablet on its side", 1280, 800, "sidebar"],
    ["a Chromebook", 1366, 768, "sidebar"],
    ["a low window on a Chromebook", 1366, 400, "bottom"],
    ["half the screen of a Chromebook", 683, 768, "bottom"],
  ])("%s", (_, width, height, place) => {
    expect(navigationPlace(width, height)).toBe(place);
  });
});
