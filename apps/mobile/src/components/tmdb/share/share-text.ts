import { t } from "@/locales/text";

/** What can be put in the text. In it, each is its name in braces: `{title}`. */
export const SHARE_PARTS = ["title", "year", "description"] as const;
export type SharePart = (typeof SHARE_PARTS)[number];

export const DEFAULT_SHARE_TEXT = t("share.defaultText");

/** The longest post on X. */
const MAX_POST = 280;
/** Less of a description than this says nothing. */
const MIN_DESCRIPTION = 24;

/** As X counts: characters outside the Latin, Greek, Arabic… blocks and common punctuation, and emoji, are two. */
function postLength(text: string): number {
  let length = 0;
  for (const character of text) {
    const code = character.codePointAt(0)!;
    const isOne = code <= 0x10ff || (code >= 0x2000 && code <= 0x200d) || (code >= 0x2010 && code <= 0x201f);
    length += isOne ? 1 : 2;
  }
  return length;
}

/** Cuts after a whole word. Empty when there is no room for something that makes sense. */
function shorten(text: string, room: number): string {
  if (postLength(text) <= room) return text;
  if (room < MIN_DESCRIPTION) return "";
  let cut = "";
  for (const character of text) {
    // Two for the "…".
    if (postLength(cut + character) > room - 2) break;
    cut += character;
  }
  // Languages without spaces are cut between characters.
  const atWord = cut.replace(/\s+\S*$/, "");
  return `${(atWord || cut).replace(/[\s.,;:!?–—-]+$/, "")}…`;
}

const partPattern = new RegExp(`\\{(${SHARE_PARTS.join("|")})\\}`, "g");

/** A part we know nothing about goes, with the brackets or quotes right around it. */
function withoutPart(text: string, part: SharePart): string {
  return text.replace(new RegExp(`\\(\\{${part}\\}\\)|\\[\\{${part}\\}\\]|“\\{${part}\\}”|"\\{${part}\\}"|\\{${part}\\}`, "g"), "");
}

const tidy = (text: string) =>
  text
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

function fill(template: string, values: Partial<Record<SharePart, string>>): string {
  let text = template;
  for (const part of SHARE_PARTS) if (!values[part]) text = withoutPart(text, part);
  // All at once, so that braces in a title stay as they are.
  return tidy(text.replace(partPattern, (_, part: SharePart) => values[part] ?? ""));
}

/**
 * The text that goes with the picture. Null is Cinq's own. A description gets the room that the rest of
 * the post leaves.
 */
export function fillShareText(template: string | null, values: Partial<Record<SharePart, string>>): string {
  const text = template ?? DEFAULT_SHARE_TEXT;
  const times = text.split("{description}").length - 1;
  if (times === 0 || !values.description) return fill(text, values);
  // With one character in its place, so that the spaces and quotes around it count too.
  const rest = postLength(fill(text, { ...values, description: "x" })) - times;
  const room = Math.floor((MAX_POST - rest) / times);
  return fill(text, { ...values, description: shorten(tidy(values.description), room) });
}

/** Puts a part where the cursor is, or over the selection, with a space where it would touch a word. */
export function insertPart(text: string, { start, end }: { start: number; end: number }, part: SharePart) {
  const before = text.slice(0, start);
  const after = text.slice(end);
  const inserted = `${/[^\s([“"#@]$/.test(before) ? " " : ""}{${part}}${/^[\p{L}\p{N}{(“#@]/u.test(after) ? " " : ""}`;
  return { text: before + inserted + after, cursor: start + inserted.length };
}
