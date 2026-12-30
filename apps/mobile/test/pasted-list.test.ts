import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  aiPrompt,
  closestYearFirst,
  needsSplitting,
  parsePastedList,
  toText,
} from "@/components/watchlist/paste/pasted-lines";
import { usePastedList } from "@/store/pasted-list-store";

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));

const titles = (text: string) => parsePastedList(text).map((line) => line.title);
const one = (text: string) => {
  const [line] = parsePastedList(text);
  return line && [line.title, line.type, line.year];
};

describe("reading a pasted list", () => {
  it("takes one title per line, without empty lines and rules", () => {
    expect(titles("Dune\r\n\r\n  Arrival  \n---\n...\nHeat\n")).toEqual(["Dune", "Arrival", "Heat"]);
  });

  it("drops bullets, numbers, checkboxes and emoji", () => {
    const text = "- Dune\n* Arrival\n• Heat\n1. Alien\n12) Aliens\n- [ ] Tenet\n- [x] 3. Up\n☑️ Jaws\n🎬 Big\n**Rocky**\n–Her";
    expect(titles(text)).toEqual(["Dune", "Arrival", "Heat", "Alien", "Aliens", "Tenet", "Up", "Jaws", "Big", "Rocky", "Her"]);
  });

  it("keeps numbers and symbols that belong to the title", () => {
    const names = ["12 Angry Men", "1917", "300", "2001: A Space Odyssey", "Blade Runner 2049", "[REC]", "#Alive", "3:10 to Yuma", "M", "Se7en", "Spider-Man", "(500) Days of Summer"];
    expect(titles(names.join("\n"))).toEqual(names);
  });

  it("reads the year, and leaves out what is written after it", () => {
    expect(one("Dune (2021)")).toEqual(["Dune", "movie", "2021"]);
    expect(one("Dune [2021] - Anna says it's great")).toEqual(["Dune", "movie", "2021"]);
    expect(one("Dune, 2021")).toEqual(["Dune", "movie", "2021"]);
    expect(one("(1984) Dune")).toEqual(["Dune", "movie", "1984"]);
    expect(one("Blade Runner - 2049")).toEqual(["Blade Runner - 2049", "movie", null]);
    expect(one("2012 (2009)")).toEqual(["2012", "movie", "2009"]);
  });

  it("sees that something is a show", () => {
    expect(one("Fargo (TV)")).toEqual(["Fargo", "tv", null]);
    expect(one("Fargo (2014) (TV series)")).toEqual(["Fargo", "tv", "2014"]);
    expect(one("Breaking Bad (2008–2013)")).toEqual(["Breaking Bad", "tv", "2008"]);
    expect(one("Severance (2022 - )")).toEqual(["Severance", "tv", "2022"]);
    expect(one("The Bear - season 3")).toEqual(["The Bear", "tv", null]);
    expect(one("Slow Horses S02E05 from here")).toEqual(["Slow Horses", "tv", null]);
    expect(one("Season of the Witch")).toEqual(["Season of the Witch", "movie", null]);
  });

  it("reads the labels of an AI app, or your own", () => {
    for (const line of ["Dark (2017): TV", "Dark: TV (2017)", "Dark (2017) - TV show", "Dark (2017) [TV]", "TV: Dark (2017)", "Dark (2017) | series"]) {
      expect(one(line)).toEqual(["Dark", "tv", "2017"]);
    }
    for (const line of ["Dune (2021): movie", "Dune (2021): Movie.", "Dune: film (2021)", "Dune (2021) (movie)", "Movie: Dune (2021)", "**Dune** (2021), movie"]) {
      expect(one(`TV shows:\n${line}`)).toEqual(["Dune", "movie", "2021"]);
    }
    expect(one("Mission: Impossible (1996): movie")).toEqual(["Mission: Impossible", "movie", "1996"]);
    expect(one("Mission: Impossible: TV")).toEqual(["Mission: Impossible", "tv", null]);
    expect(one("Open Season 2: movie")).toEqual(["Open Season 2", "movie", null]);
  });

  it("doesn't take a word of the title for a label", () => {
    const names = ["Scary Movie", "The Truman Show", "Pokémon: The First Movie", "Bee Movie", "The Lego Movie", "Reality TV"];
    expect(parsePastedList(names.join("\n")).map(({ title, type }) => [title, type])).toEqual(names.map((name) => [name, "movie"]));
  });

  it("uses headings for the lines below them", () => {
    const lines = parsePastedList("To watch:\nHeat\n## TV shows\nDark\nComedy:\nBarry\nFargo (film)\nMovies:\nJaws");
    expect(lines.map(({ title, type }) => [title, type])).toEqual([
      ["Heat", "movie"],
      ["Dark", "tv"],
      ["Barry", "tv"],
      ["Fargo", "movie"],
      ["Jaws", "movie"],
    ]);
  });

  it("removes quotes around a title, but not in it", () => {
    expect(titles("“Heat”\n'Jaws',\nOcean's Eleven\nSchindler’s List")).toEqual(["Heat", "Jaws", "Ocean's Eleven", "Schindler’s List"]);
  });

  it("takes a title that is there twice once, but not its remake", () => {
    expect(parsePastedList("Dune\n- dune\nDune (1984)\nDune (2021)")).toHaveLength(3);
  });

  it("notices titles that share a line", () => {
    expect(needsSplitting("Dune, Arrival, Heat, Alien")).toBe(true);
    expect(needsSplitting("The Good, the Bad and the Ugly\nSex, Lies, and Videotape")).toBe(false);
  });

  it("asks an AI for text that it can read", () => {
    expect(aiPrompt(" Dune and Heat ")).toMatch(/My notes:\nDune and Heat$/);
    const answer = "Here is your list:\n\n```text\nDune (2021): movie\nBreaking Bad (2008): TV\n```";
    expect(parsePastedList(answer).map(({ title, type, year }) => [title, type, year])).toEqual([
      ["Dune", "movie", "2021"],
      ["Breaking Bad", "tv", "2008"],
    ]);
  });
});

it("puts the right year first and keeps the order otherwise", () => {
  const found = [{ year: "1984" }, {}, { year: "2020" }, { year: "2021" }, { year: "2000" }];
  const [first, unknown, before, exact, last] = found;
  expect(closestYearFirst(found, "2021", ({ year }) => year)).toEqual([exact, before, first, unknown, last]);
  expect(closestYearFirst(found, null, ({ year }) => year)).toBe(found);
});

describe("going through it", () => {
  const list = () => usePastedList.getState();
  const outcomes = () => list().lines.map((line) => line.outcome);
  beforeEach(() => list().start("watchlist", parsePastedList("Dune\nShows:\nDark\nFargo")));

  it("goes on after every answer, and stops after the last", () => {
    list().settle("added");
    list().settle("skipped");
    list().settle("added");
    expect(outcomes()).toEqual(["added", "skipped", "added"]);
    expect(list().index).toBe(3);
  });

  it("keeps a line added when you go back and then on again", () => {
    list().settle("added");
    list().goBack();
    list().settle("skipped");
    expect(outcomes()).toEqual(["added", null, null]);
  });

  it("opens a line again for undo", () => {
    list().settle("added");
    list().settle("skipped");
    list().reopen(0);
    expect([list().index, ...outcomes()]).toEqual([0, null, "skipped", null]);
  });

  it("goes through the skipped ones again", () => {
    list().settle("skipped");
    list().settle("added");
    list().settle("skipped");
    list().retrySkipped();
    expect(list().index).toBe(1);
    expect(list().lines.map((line) => line.title)).toEqual(["Dark", "Dune", "Fargo"]);
    expect(outcomes()).toEqual(["added", null, null]);
  });

  it("gives back what wasn't added as text, which reads the same", () => {
    list().settle("added");
    list().editRest();
    expect(list()).toMatchObject({ listId: "watchlist", lines: [], draft: "Dark (TV)\nFargo (TV)" });
    expect(toText(parsePastedList(list().draft))).toBe(list().draft);
  });

  it("is only forgotten when it is done", () => {
    list().forgetIfDone();
    expect(list().lines).toHaveLength(3);
    for (let line = 0; line < 3; line += 1) list().settle("skipped");
    list().forgetIfDone();
    expect(list().lines).toEqual([]);
  });
});
