import { expect, it } from "vite-plus/test";
import { DEFAULT_SHARE_TEXT, fillShareText, insertPart } from "@/components/tmdb/share/share-text";

const film = {
  title: "Eternal Sunshine of the Spotless Mind",
  year: "2004",
  description: "Joel Barish, heartbroken that his girlfriend underwent a procedure to erase him from her memory, decides to do the same.",
};

it("has a text of its own, with the hashtag", () => {
  expect(fillShareText(null, film)).toBe("#nw Now watching Eternal Sunshine of the Spotless Mind (2004)");
});

it("puts the parts where you want them", () => {
  expect(fillShareText("{year}: {title}!\n\n“{description}”", film)).toBe(
    `2004: ${film.title}!\n\n“${film.description}”`,
  );
  expect(fillShareText("Movie night", film)).toBe("Movie night");
  expect(fillShareText("", film)).toBe("");
});

it("leaves out what isn't known, with its brackets and quotes", () => {
  expect(fillShareText(null, { title: "Untitled" })).toBe("#nw Now watching Untitled");
  expect(fillShareText("{title} “{description}” tonight", { title: "Dune" })).toBe("Dune tonight");
});

it("doesn't fill in braces that are part of a title", () => {
  expect(fillShareText("{title} ({year})", { title: "The {year} {x}", year: "1999" })).toBe("The {year} {x} (1999)");
});

it("shortens a description after a whole word, so that the post fits on X", () => {
  const text = fillShareText("#nw {title}: {description} Join me!", { ...film, description: "Some words here. ".repeat(40) });
  expect(text).toMatch(/ (Some|words|here)… Join me!$/);
  expect(text.length).toBeGreaterThan(250);
  expect(text.length).toBeLessThan(280);
  // Characters that X counts as two.
  const japanese = fillShareText("{description}", { description: "映画".repeat(200) });
  expect(japanese).toHaveLength(140);
});

it("inserts a part at the cursor, with spaces where it needs them", () => {
  expect(insertPart("Watching", { start: 8, end: 8 }, "title")).toEqual({ text: "Watching {title}", cursor: 16 });
  expect(insertPart("()", { start: 1, end: 1 }, "year")).toEqual({ text: "({year})", cursor: 7 });
  expect(insertPart("See this now", { start: 4, end: 8 }, "title")).toEqual({ text: "See {title} now", cursor: 11 });
  expect(insertPart(DEFAULT_SHARE_TEXT, { start: 0, end: 0 }, "title").text).toBe(`{title} ${DEFAULT_SHARE_TEXT}`);
});
