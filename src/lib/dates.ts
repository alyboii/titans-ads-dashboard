import type { ComparedRange, Range } from "./ads";

const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_DAYS = 28; // four full weeks, so weekdays match the previous period
export const MAX_DAYS = 90;
const HISTORY_MONTHS = 37; // Meta has no older numbers

/** Calendar dates are handled as UTC midnights, so summer time cannot shift them. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function countDays({ since, until }: Range): number {
  return Math.round((Date.parse(`${until}T00:00:00Z`) - Date.parse(`${since}T00:00:00Z`)) / DAY_MS) + 1;
}

export function eachDay({ since, until }: Range): string[] {
  return Array.from({ length: countDays({ since, until }) }, (_, index) => addDays(since, index));
}

export function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
}

/** The latest day that is over in every one of these time zones. */
export function lastFullDay(timeZones: string[], now: Date): string {
  const today = (timeZone: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(now);
  const dates = (timeZones.length ? timeZones : ["UTC"]).map(today);
  return addDays(dates.sort()[0], -1);
}

/** The first day Meta still has numbers for, with a day to spare for accounts east of UTC. */
export function firstDay(now: Date): string {
  const date = new Date(now);
  date.setUTCMonth(date.getUTCMonth() - HISTORY_MONTHS);
  return addDays(date.toISOString().slice(0, 10), 1);
}

/** The period of this many days that ends on "until". */
export function lastDays(until: string, days: number): Range {
  return { since: addDays(until, 1 - days), until };
}

/** Says what is wrong with a chosen period, or null. Used by the form and the server. */
export function rangeProblem({ since, until }: Range): string | null {
  if (!isDate(since) || !isDate(until)) return "Use dates like 2026-12-01 for both since and until.";
  if (since > until) return "The start date is after the end date.";
  if (countDays({ since, until }) > MAX_DAYS) return `Choose ${MAX_DAYS} days or fewer.`;
  return null;
}

/** Adds the period of the same length right before this one. */
export function withPrevious(range: Range): ComparedRange {
  const days = countDays(range);
  return {
    ...range,
    previous: { since: addDays(range.since, -days), until: addDays(range.since, -1) },
  };
}

/** Says why Meta cannot have numbers for a valid period, or null. */
export function coverageProblem(range: Range, now: Date): string | null {
  // A day ahead of UTC, because the date changes earlier in the east.
  if (range.until > addDays(now.toISOString().slice(0, 10), 1)) return "The end date is in the future.";
  if (withPrevious(range).previous.since < firstDay(now)) {
    return `Choose a later start. Meta keeps ${HISTORY_MONTHS} months, and the period before is compared too.`;
  }
  return null;
}
