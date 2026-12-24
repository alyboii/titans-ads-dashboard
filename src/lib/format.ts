import type { Range } from "./ads";
import type { Metric } from "./metrics";

const LOCALE = "en-GB";
export const EMPTY = "–";

/** How a metric is written. The animated numbers use the same settings. */
export function numberStyle(kind: Metric["kind"], currency: string): Intl.NumberFormatOptions {
  switch (kind) {
    case "money":
      return { style: "currency", currency, minimumFractionDigits: 0, maximumFractionDigits: 0 };
    case "price":
      return { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 };
    case "percent":
      return { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 };
    case "count":
      return { maximumFractionDigits: 0 };
  }
}

/** Fractions in, percent out: a CTR of 0.0182 becomes "1.82%". */
export function formatMetric(value: number | null, kind: Metric["kind"], currency: string): string {
  return value === null ? EMPTY : new Intl.NumberFormat(LOCALE, numberStyle(kind, currency)).format(value);
}

/** Short labels for the values of a chart axis, such as "€750" or "1.5K". All get the same number of decimals. */
export function formatTick(value: number, kind: Metric["kind"], currency: string, axis: number[]): string {
  const decimals = (values: number[]) =>
    Math.min(2, Math.max(...values.map((each) => String(Number(each.toPrecision(10))).split(".")[1]?.length ?? 0)));
  if (kind === "percent") {
    const digits = decimals(axis.map((each) => each * 100));
    return new Intl.NumberFormat(LOCALE, { style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
  }
  const money = kind === "count" ? {} : { style: "currency" as const, currency };
  const digits = decimals(axis) > 0 ? 2 : 0;
  const size =
    axis[axis.length - 1] >= 10_000
      ? { notation: "compact" as const, minimumFractionDigits: 0, maximumFractionDigits: 1 }
      : { minimumFractionDigits: digits, maximumFractionDigits: digits };
  // en-US writes "K" and "M", which are easier to read than en-GB's "k" and "m".
  return new Intl.NumberFormat("en-US", { ...money, ...size }).format(value);
}

/** The size of a change without its direction, which an arrow or a word shows: 0.407 becomes "40.7%". */
export const formatChange = (value: number) => `${Math.abs(value * 100).toFixed(1)}%`;

/** The same for sentences: "41%". */
export const formatWhole = (value: number) => `${Math.abs(value * 100).toFixed(0)}%`;

export function formatDay(date: string): string {
  return new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

/** "25 Nov to 22 Dec 2026". The first year is only written when it is another one. */
export function formatPeriod({ since, until }: Range): string {
  const withYear = (date: string) => `${formatDay(date)} ${date.slice(0, 4)}`;
  if (since === until) return withYear(until);
  const sameYear = since.slice(0, 4) === until.slice(0, 4);
  return `${sameYear ? formatDay(since) : withYear(since)} to ${withYear(until)}`;
}

export function formatAge(savedAt: number, now: number): string {
  const minutes = Math.floor((now - savedAt) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
}
