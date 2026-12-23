import type { Totals } from "./ads";

type Metric = {
  key: keyof Totals;
  label: string;
  /** "money" is a sum, "price" is an amount per click or conversion. */
  kind: "money" | "price" | "count" | "percent";
  /** Which direction is good news. Spending more is neither. */
  better: "up" | "down" | null;
};

export const METRICS = [
  { key: "spend", label: "Spend", kind: "money", better: null },
  { key: "impressions", label: "Impressions", kind: "count", better: "up" },
  { key: "clicks", label: "Clicks", kind: "count", better: "up" },
  { key: "ctr", label: "CTR", kind: "percent", better: "up" },
  { key: "cpc", label: "CPC", kind: "price", better: "down" },
  { key: "conversions", label: "Conversions", kind: "count", better: "up" },
  { key: "cpa", label: "CPA", kind: "price", better: "down" },
] as const satisfies Metric[];

export type MetricKey = (typeof METRICS)[number]["key"];
export type { Metric };

export function metric(key: MetricKey): Metric {
  return METRICS.find((candidate) => candidate.key === key)!;
}

/** Growth as a fraction. Null if there is nothing to compare with. */
export function change(now: number | null, before: number | null): number | null {
  return now === null || !before ? null : (now - before) / before;
}

export type Tone = "good" | "bad" | "neutral";

/** Changes under 1% are noise, so they get no colour. */
export function tone(value: number, better: Metric["better"]): Tone {
  if (!better || Math.abs(value) < 0.01) return "neutral";
  return value > 0 === (better === "up") ? "good" : "bad";
}
