import { expect, it } from "vite-plus/test";
import { t, texts } from "@/locales/text";

it("fills in values and picks the form for a number", () => {
  expect(t("common.titles", { count: 1 })).toBe("1 title");
  expect(t("common.titles", { count: 0 })).toBe("0 titles");
  expect(t("lists.removeFrom", { title: "Dune {{list}}", list: "Watchlist" })).toBe("Remove Dune {{list}} from Watchlist");
  // These are for the user's own text, which is filled in later.
  expect(t("share.defaultText")).toBe("#nw Now watching {title} ({year})");
});

it("has both forms of every text that depends on a number", () => {
  for (const [part, group] of Object.entries(texts)) {
    const forms = (end: string) =>
      Object.keys(group)
        .filter((key) => key.endsWith(end))
        .map((key) => `${part}.${key.slice(0, -end.length)}`);
    expect(forms("_one")).toEqual(forms("_other"));
  }
});
