import { eachDay } from "./dates";

/** The shapes the dashboard works with. Independent of how Meta names things. */
export type Day = {
  date: string; // YYYY-MM-DD in the ad account's time zone
  spend: number;
  impressions: number;
  clicks: number;
};

export type Campaign = {
  id: string;
  name: string;
  objective: string;
  status: CampaignStatus;
  /** What counts as a conversion here. Null if the objective has none. */
  conversionEvent: "purchase" | "lead" | "app install" | null;
  days: (Day & { conversions: number | null })[];
};

export type CampaignStatus =
  | "ACTIVE"
  | "PAUSED"
  | "WITH_ISSUES"
  | "IN_PROCESS"
  | "ARCHIVED"
  | "DELETED"
  | "UNKNOWN";

export type AdAccount = { id: string; name: string; currency: string; timeZone: string };
export type Business = {
  id: string;
  name: string;
  accounts: AdAccount[];
  /** True if the list of accounts may not be read. That is not the same as having none. */
  blocked: boolean;
};

export type Range = { since: string; until: string };
export type ComparedRange = Range & { previous: Range };

export type Totals = {
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number | null;
  ctr: number | null;
  cpc: number | null;
  cpa: number | null;
};

type Sum = Pick<Totals, "spend" | "impressions" | "clicks" | "conversions"> & { spendOnConversions: number };
type WithDays = Pick<Campaign, "days">;

const emptySum = (): Sum => ({ spend: 0, impressions: 0, clicks: 0, conversions: null, spendOnConversions: 0 });

function add(sum: Sum, day: Campaign["days"][number]) {
  sum.spend += day.spend;
  sum.impressions += day.impressions;
  sum.clicks += day.clicks;
  if (day.conversions !== null) {
    sum.conversions = (sum.conversions ?? 0) + day.conversions;
    sum.spendOnConversions += day.spend;
  }
}

/**
 * Ratios are worked out from the sums. The average of campaign CTRs would give
 * a tiny campaign as much weight as a big one.
 */
function withRatios({ spendOnConversions, ...sum }: Sum): Totals {
  const { spend, impressions, clicks, conversions } = sum;
  return {
    ...sum,
    ctr: impressions ? clicks / impressions : null,
    cpc: clicks ? spend / clicks : null,
    // Awareness campaigns have no conversions, so their spend is left out.
    cpa: conversions ? spendOnConversions / conversions : null,
  };
}

/** Adds up campaigns over a period. */
export function totals(campaigns: WithDays[], { since, until }: Range): Totals {
  const sum = emptySum();
  for (const { days } of campaigns) {
    for (const day of days) if (day.date >= since && day.date <= until) add(sum, day);
  }
  return withRatios(sum);
}

/** Adds up campaigns for each day of a period. */
export function dailyTotals(campaigns: WithDays[], range: Range): (Totals & { date: string })[] {
  const sums = new Map(eachDay(range).map((date) => [date, emptySum()]));
  for (const { days } of campaigns) {
    for (const day of days) {
      const sum = sums.get(day.date);
      if (sum) add(sum, day);
    }
  }
  return [...sums].map(([date, sum]) => ({ date, ...withRatios(sum) }));
}

/** Money in different currencies cannot be added up. Null means "do not show a sum". */
export function sharedCurrency(accounts: Pick<AdAccount, "currency">[]): string | null {
  const currencies = new Set(accounts.map((account) => account.currency));
  return currencies.size === 1 ? [...currencies][0] : null;
}
