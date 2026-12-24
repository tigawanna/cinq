/**
 * Calendar dates as text, YYYY-MM-DD, like TMDB's air and release dates. They have no
 * time and no zone, so they are compared as text. Only `localToday` looks at the
 * clock. Never write `new Date("2027-01-09")`: that is midnight in London, which is
 * still the day before in New York.
 */

function toText(date: Date) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}-${String(date.getDate()).padStart(2, "0")}`;
}

/** This day at `hour` on this phone. */
export function atHour(date: string, hour: number): Date {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(year, month - 1, day, hour);
}

/** The date on this phone right now. */
export const localToday = (now = new Date()) => toText(now);

export function addDays(date: string, days: number): string {
  // At noon, so that a change to or from summer time can't move it to another day.
  const moved = atHour(date, 12);
  moved.setDate(moved.getDate() + days);
  return toText(moved);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((atHour(to, 12).getTime() - atHour(from, 12).getTime()) / 86_400_000);
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const LONG_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "9 Jan", with the year unless it is this year's. */
export function formatDate(date: string, today: string): string {
  const day = atHour(date, 12);
  const short = `${day.getDate()} ${MONTHS[day.getMonth()]}`;
  return date.slice(0, 4) === today.slice(0, 4) ? short : `${short} ${date.slice(0, 4)}`;
}

/** "Saturday 9 Jan". */
export const formatWeekday = (date: string, today: string) =>
  `${WEEKDAYS[atHour(date, 12).getDay()]} ${formatDate(date, today)}`;

/** "Today", "Tomorrow", "Yesterday", "Saturday 9 Jan" within two weeks, and a date after that. */
export function formatDay(date: string, today: string): string {
  const days = daysBetween(today, date);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days > 1 && days < 14) return formatWeekday(date, today);
  return formatDate(date, today);
}

/** "January", with the year unless it is this year's. */
export function monthHeading(date: string, today: string): string {
  const month = LONG_MONTHS[atHour(date, 12).getMonth()] ?? "";
  if (date.slice(0, 4) === today.slice(0, 4)) return month;
  return `${month} ${date.slice(0, 4)}`;
}
