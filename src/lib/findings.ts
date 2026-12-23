import { totals, type ComparedRange } from "./ads";
import { countDays } from "./dates";
import { formatMetric, formatWhole } from "./format";
import { change, metric, type Tone } from "./metrics";
import type { CampaignRow } from "./selection";

const MIN_SHARE = 0.05;

export type Finding = {
  tone: Tone;
  icon: "up" | "down" | "steady" | "warning" | "none";
  title: string;
  text: string;
  campaignId?: string;
};

/**
 * Says in words what moved. Plain rules, so the same numbers always give the
 * same text and every sentence can be traced back to a calculation.
 */
export function findings(campaigns: CampaignRow[], range: ComparedRange, currency: string): Finding[] {
  const period = (rows: CampaignRow[]) => ({ now: totals(rows, range), before: totals(rows, range.previous) });
  const price = (value: number | null) => formatMetric(value, "price", currency);
  const found: Finding[] = [];

  const { now, before } = period(campaigns);
  const cpa = change(now.cpa, before.cpa);
  if (cpa !== null) {
    const steady = Math.abs(cpa) < 0.01;
    found.push({
      tone: steady ? "neutral" : cpa < 0 ? "good" : "bad",
      icon: steady ? "steady" : cpa < 0 ? "down" : "up",
      title: steady ? `Cost per conversion held at ${price(now.cpa)}` : `Each conversion now costs ${price(now.cpa)}`,
      text: `Spend ${moved(change(now.spend, before.spend))} and conversions ${moved(change(now.conversions, before.conversions))} against the previous ${countDays(range)} days.`,
    });
  }
  if (campaigns.length < 2) return [...found, ...withoutConversions(campaigns)];

  const byCpa = campaigns
    .map((campaign) => {
      const { now, before } = period([campaign]);
      return { campaign, now, before, cpa: change(now.cpa, before.cpa) };
    })
    .filter((row): row is typeof row & { cpa: number } => row.cpa !== null)
    // With little money behind it, one conversion more or less already looks like big news.
    .filter((row) => row.now.spend >= MIN_SHARE * now.spend)
    .sort((a, b) => b.cpa - a.cpa);
  const worst = byCpa.at(0);
  const best = byCpa.at(-1);

  if (worst && worst.cpa > 0.05) {
    // CPA is CPC divided by conversions per click, so one of the two explains it.
    const rate = ({ conversions, clicks }: typeof now) => (clicks ? (conversions ?? 0) / clicks : null);
    const cpc = change(worst.now.cpc, worst.before.cpc) ?? 0;
    const perClick = change(rate(worst.now), rate(worst.before)) ?? 0;
    const percent = (value: number | null) => formatMetric(value, "percent", currency);
    const reason =
      cpc >= -perClick
        ? `${metric("cpc").label} moved from ${price(worst.before.cpc)} to ${price(worst.now.cpc)}.`
        : `Conversions per click moved from ${percent(rate(worst.before))} to ${percent(rate(worst.now))}.`;
    found.push({
      tone: "bad",
      icon: "warning",
      title: worst.campaign.name,
      text: `CPA is up ${formatWhole(worst.cpa)} to ${price(worst.now.cpa)}. ${reason}`,
      campaignId: worst.campaign.id,
    });
  }
  if (best && best !== worst && best.cpa < -0.03) {
    found.push({
      tone: "good",
      icon: "steady",
      title: best.campaign.name,
      text: `CPA is down ${formatWhole(best.cpa)} to ${price(best.now.cpa)}, on ${formatWhole(best.now.spend / now.spend)} of the spend.`,
      campaignId: best.campaign.id,
    });
  }
  return [...found, ...withoutConversions(campaigns)];
}

function withoutConversions(campaigns: CampaignRow[]): Finding[] {
  const campaign = campaigns.find(({ conversionEvent }) => conversionEvent === null);
  if (!campaign) return [];
  return [
    {
      tone: "neutral",
      icon: "none",
      title: campaign.name,
      text: `Its objective is ${campaign.objective.toLowerCase()}, so no conversions are counted and there is no CPA.`,
      ...(campaigns.length > 1 && { campaignId: campaign.id }),
    },
  ];
}

const moved = (value: number | null) =>
  value === null || Math.abs(value) < 0.005 ? "did not change" : `${value > 0 ? "rose" : "fell"} ${formatWhole(value)}`;
