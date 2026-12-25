import { totals, type ComparedRange, type Totals } from "./ads";
import { lastDays, withPrevious } from "./dates";
import { findings, verdict, type Finding, type VerdictText } from "./findings";
import type { Problem, Report } from "./report";
import { select, type CampaignRow } from "./selection";

export type Weekly = {
  /** The chosen account, or the business if the report covers all of its accounts. */
  title: string;
  /** The last seven full days and the seven before them. */
  range: ComparedRange;
  /** Null if there is nothing to add up. */
  numbers: {
    currency: string;
    verdict: VerdictText;
    findings: Finding[];
    now: Totals;
    before: Totals;
    /** The most expensive first. Campaigns without spend in either week are left out. */
    campaigns: { campaign: CampaignRow; now: Totals; before: Totals }[];
  } | null;
  /** The accounts have campaigns, but in currencies that cannot be added up. */
  mixedCurrencies: boolean;
  /** Accounts whose numbers are not in this report, and why. */
  missing: { name: string; problem: Problem | null }[];
  /** When the oldest numbers came from Meta, if some could not be updated. */
  oldSince: number | null;
};

/**
 * The report for one week, cut out of the 28-day report the dashboard already
 * has. It uses the dashboard's own sums and rules, so the two cannot disagree.
 */
export function weekly(report: Report, accountId: string | null): Weekly {
  const range = withPrevious(lastDays(report.range.until, 7));
  const { account, counted, currency } = select(report, { account: accountId, campaign: null, status: null });
  const inReport = account ? [account] : report.accounts;
  const old = inReport.flatMap(({ problem, campaigns, savedAt }) => (problem && campaigns && savedAt !== null ? savedAt : []));
  const active = counted
    .map((campaign) => ({ campaign, now: totals([campaign], range), before: totals([campaign], range.previous) }))
    .filter(({ now, before }) => now.spend > 0 || before.spend > 0)
    .sort((a, b) => b.now.spend - a.now.spend);
  const rows = active.map(({ campaign }) => campaign);

  return {
    title: account?.account.name ?? report.business.name,
    range,
    numbers:
      rows.length > 0 && currency !== null
        ? {
            currency,
            verdict: verdict(rows, range, currency, true),
            findings: findings(rows, range, currency),
            now: totals(rows, range),
            before: totals(rows, range.previous),
            campaigns: active,
          }
        : null,
    mixedCurrencies: counted.length > 0 && currency === null,
    missing: inReport.flatMap(({ account, campaigns, problem }) => (campaigns ? [] : { name: account.name, problem })),
    oldSince: old.length ? Math.min(...old) : null,
  };
}
