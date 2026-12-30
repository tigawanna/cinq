import { MAX_QUERY_LENGTH, type MediaType } from "@cinq/tmdb";

/** One title of a pasted list, and what became of it. */
export interface PastedLine {
  /** As it was in the notes, without its bullet or number. */
  text: string;
  /** What to search for: the line without bullets, numbers, year and comments. */
  title: string;
  /** Movies, unless the line or the heading above it says that it is a show. */
  type: MediaType;
  year: string | null;
  outcome: "added" | "skipped" | null;
}

/** Emoji, ticks and boxes, with the invisible characters that come with them. */
const SYMBOLS = /[\uD83C-\uD83E][\uDC00-\uDFFF]|[\u2600-\u27BF\u2B50\uFE0F\u200B-\u200D\u2060\uFEFF]/g;
/** "- ", "* ", "[x] ", "3. ", "3) ". Not "12 Angry Men", "[REC]" or "#Alive". */
const MARKER = /^(?:[-*•·◦‣▪■□●○–—>]+\s*|[+#]+\s+|\[[ xX]?\]\s*|\d{1,3}[.)]\s+)/;

const SHOW_WORDS = String.raw`(?:tv|(?:tv\s*)?(?:shows?|series)|(?:mini-?|limited)\s?series)`;
const MOVIE_WORDS = String.raw`(?:(?:tv\s*)?(?:movie|film))`;
/**
 * What says whether it is a show or a movie, by an AI app or by hand: "Dark (TV)", "Dark: TV", "Dark - TV" or
 * "TV: Dark". A word without a sign is part of the title, as in "Scary Movie" and "The Truman Show".
 */
const labels = (words: string) => [
  new RegExp(String.raw`[([]\s*${words}\s*[)\]]`, "i"),
  new RegExp(String.raw`(?<=\S)\s*(?::|\||,|\s[–—-])\s*${words}[.,;]?$`, "i"),
  new RegExp(String.raw`^${words}\s*[:|]\s*(?=\S)`, "i"),
];
const LABELS: [MediaType, RegExp[]][] = [
  ["tv", labels(SHOW_WORDS)],
  ["movie", labels(MOVIE_WORDS)],
];
/** "Season 2", "S2" or "S02E05", and all that follows. */
const SEASON = /[\s,:([–-]+(?:seasons?\s*\d+|s\d{1,2}(?:\s*e\d{1,3})?)\b.*$/i;
/** "(2021)", or for a show "(2008-2013)" and "(2022- )". */
const YEAR_NOTE = /[([]\s*(\d{4})(\s*[-–—]\s*(?:\d{4}|present)?)?\s*[)\]]/i;
const YEAR_AT_END = /\s*[,–—-]\s*(\d{4})$/;

const PLAIN_HEADING = /^(?:my\s+)?(?:movies|films|tv|(?:tv\s*)?(?:shows|series))(?:\s+(?:to watch|list|watchlist))?$/i;

/** A title that is announced has a year too. "Blade Runner - 2049" doesn't. */
const isYear = (year: string) => Number(year) >= 1880 && Number(year) <= new Date().getFullYear() + 5;

function withoutMarkers(text: string) {
  let rest = text.replace(SYMBOLS, "").replace(/\*\*|__/g, "").replace(/\s+/g, " ").trim();
  // "- [ ] 3. Dune" has three of them.
  for (let marker = MARKER.exec(rest); marker; marker = MARKER.exec(rest)) rest = rest.slice(marker[0].length);
  return rest;
}

/** The type a heading like "TV shows:" gives to the lines below it. Undefined if the line is no heading. */
function headingType(line: string): MediaType | "unclear" | undefined {
  if (!line.endsWith(":") && !PLAIN_HEADING.test(line)) return undefined;
  const isShows = /\b(?:tv|shows?|series)\b/i.test(line);
  const isMovies = /\b(?:movies?|films?)\b/i.test(line);
  if (isShows === isMovies) return "unclear";
  return isShows ? "tv" : "movie";
}

/** Takes the label off a title. The type is null if it has none. */
function readLabel(title: string): { title: string; type: MediaType | null } {
  for (const [type, patterns] of LABELS) {
    const label = patterns.find((pattern) => pattern.test(title));
    if (label) return { title: title.replace(label, " ").replace(/\s+/g, " ").trim(), type };
  }
  return { title, type: null };
}

function parseLine(line: string, headed: MediaType): PastedLine {
  const label = readLabel(line);
  let type = label.type;
  let title = label.title;
  let year: string | null = null;

  const note = YEAR_NOTE.exec(title);
  if (note?.[1] && isYear(note[1])) {
    year = note[1];
    // Only shows run from one year to another.
    if (note[2]) type ??= "tv";
    // What follows the year is a comment, unless the line starts with it.
    title = title.slice(0, note.index).trim() || title.slice(note[0].length).trim();
  } else {
    const end = YEAR_AT_END.exec(title);
    if (end?.[1] && end.index > 0 && isYear(end[1])) {
      year = end[1];
      title = title.slice(0, end.index);
    }
  }

  // "Dune: movie (2021)" only ends with its label now.
  if (!type) ({ title, type } = readLabel(title));

  const season = type === "movie" ? null : SEASON.exec(title);
  if (season && season.index > 0) {
    type = "tv";
    title = title.slice(0, season.index);
  }

  title = title
    .replace(/\s+/g, " ")
    .replace(/^["“”'‘’]+(.+?)["“”'’]+[,;]?$/, "$1")
    .replace(/[\s,;–—-]+$/, "")
    .slice(0, MAX_QUERY_LENGTH)
    .trim();
  return { text: line, title: title || line.slice(0, MAX_QUERY_LENGTH), type: type ?? headed, year, outcome: null };
}

/** The titles in a pasted text, one per line, each once. Headings and empty lines are left out. */
export function parsePastedList(text: string): PastedLine[] {
  const lines = new Map<string, PastedLine>();
  let headed: MediaType = "movie";
  for (const raw of text.split(/\r\n|[\n\r\u2028]/)) {
    const line = withoutMarkers(raw);
    // Nothing, a rule like "---" or "...", or the frame that AI apps put around a list.
    if (!/[^\s\-_=*.…~|/\\]/.test(line) || line.startsWith("```")) continue;
    const heading = headingType(line);
    if (heading) {
      if (heading !== "unclear") headed = heading;
      else if (/\b(?:movies?|films?)\b/i.test(line)) headed = "movie";
      continue;
    }
    const parsed = parseLine(line, headed);
    const key = [parsed.type, parsed.year, parsed.title.toLowerCase()].join("/");
    if (!lines.has(key)) lines.set(key, parsed);
  }
  return [...lines.values()];
}

/** Whether several titles seem to share a line: then somebody has to split them first. */
export function needsSplitting(text: string): boolean {
  return text.split(/[\n\r]/).some((line) => line.trim().length > 120 || (line.match(/[,;|]/g) ?? []).length >= 3);
}

/** Back to text, to edit what is left. A show keeps its type without the heading that gave it. */
export function toText(lines: PastedLine[]): string {
  return lines
    .map(({ text, type }) => (type === "tv" && parsePastedList(text)[0]?.type !== "tv" ? `${text} (TV)` : text))
    .join("\n");
}

/** Puts what came out in that year first, and then the year before and after: dates differ per country. */
export function closestYearFirst<T>(results: T[], year: string | null, yearOf: (result: T) => string | undefined): T[] {
  if (!year) return results;
  const distance = (result: T) => Math.min(2, Math.abs(Number(yearOf(result) ?? 0) - Number(year)));
  return [...results].sort((a, b) => distance(a) - distance(b));
}

/** For an AI app of your own: Cinq has none. */
export function aiPrompt(text: string): string {
  return [
    "Turn my notes into a plain list of the movies and TV shows in them, so that I can paste it into an app.",
    "- One movie or show per line, and nothing else: no numbers, bullets, headings or comments.",
    "- Fix typos, and write each title the way TMDB does.",
    "- Add the year in brackets if you are sure of it.",
    "- End every line with a label: movie or TV.",
    "- Don't add titles, and don't leave any out. If you don't recognise one, keep it as I wrote it.",
    "",
    "It should look like this:",
    "Dune (2021): movie",
    "Breaking Bad (2008): TV",
    "",
    "My notes:",
    text.trim(),
  ].join("\n");
}
