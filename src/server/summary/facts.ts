import { totals, type Campaign, type ComparedRange } from "@/lib/ads";
import { countDays } from "@/lib/dates";
import { shownRange, STATUS_LABELS, type Filters } from "@/lib/filters";
import { formatChange, formatMetric, formatPeriod, formatWhole } from "@/lib/format";
import { change, METRICS, type Metric } from "@/lib/metrics";
import { problemText } from "@/lib/problem-text";
import type { Report } from "@/lib/report";
import { select } from "@/lib/selection";

const MAX_CAMPAIGNS = 15;
const MAX_NAME = 120;

export type Facts = ReturnType<typeof summaryFacts>;

/**
 * Everything Claude gets to see: finished parts of sentences like "€11.15, was
 * €7.92, up 40.7%". Claude has nothing to calculate, so it cannot miscalculate.
 * Returns null if this view has no numbers that belong together.
 */
export function summaryFacts(
  report: Report,
  filters: Pick<Filters, "account" | "campaign" | "status" | "days" | "since" | "until">,
) {
  const { account, campaign, counted, currency } = select(report, filters);
  if (counted.length === 0 || currency === null) return null;

  const range = shownRange(report, filters);
  const spend = (rows: Campaign[]) => totals(rows, range).spend;
  const all = spend(counted);
  const bySpend = counted.toSorted((a, b) => spend([b]) - spend([a]));

  return {
    view: campaign
      ? `The campaign ${short(campaign.name)}`
      : `${account ? `The ad account ${short(account.account.name)}` : "All ad accounts"} of ${short(report.business.name)}`,
    ...(filters.status && { onlyCampaignsWithStatus: STATUS_LABELS[filters.status] }),
    period: `${formatPeriod(range)}, ${countDays(range)} days`,
    comparedWith: formatPeriod(range.previous),
    totals: compare(counted, range, currency),
    campaigns: bySpend.slice(0, MAX_CAMPAIGNS).map((row) => ({
      name: short(row.name),
      account: short(row.account.name),
      objective: row.objective,
      status: STATUS_LABELS[row.status],
      ...(all > 0 && { shareOfSpend: formatWhole(spend([row]) / all) }),
      ...compare([row], range, currency),
    })),
    smallerCampaignsNotListed: Math.max(0, counted.length - MAX_CAMPAIGNS),
    accountsWithoutData: (account ? [account] : report.accounts)
      .filter(({ campaigns }) => !campaigns)
      .map(({ account, problem }) => `${short(account.name)}: ${problem ? problemText(problem) : "no data"}`),
  };
}

function compare(rows: Campaign[], range: ComparedRange, currency: string): Record<string, string> {
  const now = totals(rows, range);
  const before = totals(rows, range.previous);
  const perClick = ({ conversions, clicks }: typeof now) => (clicks && conversions !== null ? conversions / clicks : null);
  const line = (value: number | null, old: number | null, kind: Metric["kind"]) => {
    if (value === null) return "not measured";
    const text = formatMetric(value, kind, currency);
    const moved = change(value, old);
    if (moved === null) return `${text}, nothing to compare with`;
    const direction = Math.abs(moved) < 0.0005 ? "unchanged" : `${moved > 0 ? "up" : "down"} ${formatChange(moved)}`;
    return `${text}, was ${formatMetric(old, kind, currency)}, ${direction}`;
  };
  return {
    ...Object.fromEntries(METRICS.map(({ key, label, kind }) => [label, line(now[key], before[key], kind)])),
    // CPA is CPC divided by this, so it explains what CPC does not.
    "Conversions per click": line(perClick(now), perClick(before), "percent"),
  };
}

const short = (name: string) => (name.length > MAX_NAME ? `${name.slice(0, MAX_NAME)}…` : name);
