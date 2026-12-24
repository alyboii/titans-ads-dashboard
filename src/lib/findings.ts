import { totals, type ComparedRange } from "./ads";
import { countDays } from "./dates";
import { formatChange, formatMetric, formatWhole } from "./format";
import { change, metric, tone, type Tone } from "./metrics";
import type { CampaignRow } from "./selection";

const MIN_SHARE = 0.05;

export type Finding = {
  tone: Tone;
  icon: "up" | "down" | "steady" | "warning" | "none";
  title: string;
  text: string;
  campaignId?: string;
};

export type VerdictText = { title: string; text: string };

/**
 * The most important result in one sentence. Plain rules, so the same numbers
 * always give the same text and every sentence can be traced to a calculation.
 */
export function verdict(campaigns: CampaignRow[], range: ComparedRange, currency: string, compare: boolean): VerdictText {
  const now = totals(campaigns, range);
  const before = compare ? totals(campaigns, range.previous) : null;
  const days = formatDays(countDays(range));
  const price = (value: number | null) => formatMetric(value, "price", currency);
  const spent = `${formatMetric(now.spend, "money", currency)} spent`;

  if (now.conversions === null) {
    return {
      title: now.cpc === null ? spent : `Each click costs ${price(now.cpc)}`,
      text: `${spent} in ${days}. This objective has no conversions to count.`,
    };
  }
  if (now.cpa === null) return { title: "No conversions in this period", text: `${spent} in ${days}.` };

  const cpa = change(now.cpa, before?.cpa ?? null);
  if (cpa === null || !before) {
    return {
      title: `Each conversion costs ${price(now.cpa)}`,
      text: `${spent} and ${formatMetric(now.conversions, "count", currency)} conversions in ${days}.`,
    };
  }
  return {
    title:
      Math.abs(cpa) < 0.01
        ? `Cost per conversion held at ${price(now.cpa)}`
        : `Each conversion now costs ${price(now.cpa)}, ${formatChange(cpa)} ${cpa > 0 ? "more" : "less"} than before`,
    text: `Spend ${moved(change(now.spend, before.spend))} and conversions ${moved(change(now.conversions, before.conversions))} against the previous ${days}.`,
  };
}

/** What is behind the result: the campaigns that moved, or for one campaign its two causes. */
export function findings(campaigns: CampaignRow[], range: ComparedRange, currency: string): Finding[] {
  const period = (rows: CampaignRow[]) => ({ now: totals(rows, range), before: totals(rows, range.previous) });
  const price = (value: number | null) => formatMetric(value, "price", currency);
  const found: Finding[] = [];

  const percent = (value: number | null) => formatMetric(value, "percent", currency);
  const { now, before } = period(campaigns);
  // CPA is CPC divided by conversions per click, so one of the two explains it.
  const rate = ({ conversions, clicks }: typeof now) => (clicks ? (conversions ?? 0) / clicks : null);

  if (campaigns.length < 2) {
    if (now.cpa === null || before.cpa === null) return withoutConversions(campaigns);
    const cause = (name: string, value: number | null, text: string, better: "up" | "down"): Finding => {
      const news = tone(value ?? 0, better);
      return {
        tone: news,
        icon: news === "neutral" ? "steady" : (value ?? 0) > 0 ? "up" : "down",
        // The text below shows both values, so "did not change" could contradict it.
        title: `${name} ${Math.abs(value ?? 0) < 0.005 ? "held steady" : moved(value)}`,
        text,
      };
    };
    return [
      cause("Cost per click", change(now.cpc, before.cpc), `From ${price(before.cpc)} to ${price(now.cpc)}.`, "down"),
      cause(
        "Conversions per click",
        change(rate(now), rate(before)),
        `From ${percent(rate(before))} to ${percent(rate(now))} of the clicks.`,
        "up",
      ),
    ];
  }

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
    const cpc = change(worst.now.cpc, worst.before.cpc) ?? 0;
    const perClick = change(rate(worst.now), rate(worst.before)) ?? 0;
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

const formatDays = (days: number) => (days === 1 ? "day" : `${days} days`);

const moved = (value: number | null) =>
  value === null || Math.abs(value) < 0.005 ? "did not change" : `${value > 0 ? "rose" : "fell"} ${formatWhole(value)}`;
