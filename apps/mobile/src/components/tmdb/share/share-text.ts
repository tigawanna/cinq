/** What the post says next to the picture. */
export function nowWatchingText(title: string, year?: string): string {
  return `#nw Now watching ${title}${year ? ` (${year})` : ""}`;
}
