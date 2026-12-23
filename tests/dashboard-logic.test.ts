import { describe, expect, it } from "vitest";
import { dailyTotals, totals, type AdAccount, type Campaign } from "@/lib/ads";
import { eachDay, rangeProblem, withPrevious } from "@/lib/dates";
import { pickedRange, shownRange, viewPath } from "@/lib/filters";
import { findings } from "@/lib/findings";
import { formatAge, formatMetric, formatPeriod, formatTick } from "@/lib/format";
import { change, tone } from "@/lib/metrics";
import type { Report } from "@/lib/report";
import { isAlone, ticks } from "@/lib/scale";
import { select, type CampaignRow } from "@/lib/selection";

const range = withPrevious({ since: "2026-12-08", until: "2026-12-14" });
type Daily = { spend: number; clicks: number; conversions: number | null };

/** A campaign with the same numbers every day, before and during the period. */
function campaign(id: string, before: Daily, now: Daily, extra: Partial<Campaign> = {}): Campaign {
  const days = eachDay({ since: range.previous.since, until: range.until });
  return {
    id,
    name: `Campaign ${id}`,
    objective: "Sales",
    status: "ACTIVE",
    conversionEvent: now.conversions === null ? null : "purchase",
    days: days.map((date) => ({ date, impressions: 1000, ...(date < range.since ? before : now) })),
    ...extra,
  };
}
const account = (id: string, currency = "EUR"): AdAccount => ({ id, name: id, currency, timeZone: "Europe/Berlin" });
const row = (value: Campaign): CampaignRow => ({ ...value, account: account("act_1") });

const steady: Daily = { spend: 100, clicks: 100, conversions: 10 };
const awareness: Daily = { spend: 50, clicks: 5, conversions: null };

function report(accounts: Report["accounts"]): Report {
  return { source: "sample", business: { id: "1", name: "One" }, range, createdAt: 0, accounts };
}
const entry = (id: string, campaigns: Campaign[] | null, currency?: string): Report["accounts"][number] => ({
  account: account(id, currency),
  campaigns,
  savedAt: 0,
  problem: campaigns ? null : { kind: "permission" },
});

describe("daily totals", () => {
  it("add up to the total of the period and have a row for every day", () => {
    const campaigns = [campaign("a", steady, { spend: 12.5, clicks: 7, conversions: 2 }), campaign("b", awareness, awareness)];
    const days = dailyTotals(campaigns, range);
    expect(days.map(({ date }) => date)).toEqual(eachDay(range));
    const sum = totals(campaigns, range);
    expect(days.reduce((spend, day) => spend + day.spend, 0)).toBeCloseTo(sum.spend);
    expect(days[0].cpa).toBeCloseTo(sum.cpa!);
  });
});

describe("changes", () => {
  it("need something to compare with", () => {
    expect(change(150, 100)).toBe(0.5);
    expect(change(5, 0)).toBeNull();
    expect(change(5, null)).toBeNull();
    expect(change(null, 5)).toBeNull();
    expect(change(0, 5)).toBe(-1);
  });

  it("are good or bad depending on the metric, not on the direction", () => {
    expect(tone(0.2, "up")).toBe("good");
    expect(tone(0.2, "down")).toBe("bad");
    expect(tone(-0.2, "down")).toBe("good");
    expect(tone(0.2, null)).toBe("neutral");
    expect(tone(-0.009, "up")).toBe("neutral");
  });
});

describe("periods as text", () => {
  it("name the year, and both years around New Year", () => {
    expect(formatPeriod({ since: "2026-11-25", until: "2026-12-22" })).toBe("25 Nov to 22 Dec 2026");
    expect(formatPeriod({ since: "2025-12-20", until: "2026-01-02" })).toBe("20 Dec 2025 to 2 Jan 2026");
    expect(formatPeriod({ since: "2026-12-22", until: "2026-12-22" })).toBe("22 Dec 2026");
  });
});

describe("numbers as text", () => {
  it("use the account's currency and show a dash for no value", () => {
    expect(formatMetric(21774.4, "money", "EUR")).toBe("€21,774");
    expect(formatMetric(0.523, "price", "TRY")).toBe("TRY\u00a00.52");
    expect(formatMetric(0.01272, "percent", "EUR")).toBe("1.27%");
    expect(formatMetric(null, "price", "EUR")).toBe("–");
  });

  it("stay short on the axis", () => {
    expect(formatTick(750, "money", "EUR", 1000)).toBe("€750");
    expect(formatTick(2.5, "price", "EUR", 10)).toBe("€2.50");
    expect(formatTick(150_000, "count", "EUR", 200_000)).toBe("150K");
    expect(formatTick(0.015, "percent", "EUR", 0.02)).toBe("1.5%");
  });

  it("say how old the data is", () => {
    const minutes = (count: number) => formatAge(0, count * 60_000);
    expect([-1, 0, 5, 59, 60, 185].map(minutes)).toEqual([
      "just now", "just now", "5 min ago", "59 min ago", "1 hour ago", "3 hours ago",
    ]);
  });
});

describe("a line with gaps", () => {
  it("marks values that have no neighbour to connect to", () => {
    const values = [null, 4, null, 5, 6, null, 0];
    expect(values.map((_, index) => isAlone(values, index))).toEqual([false, true, false, false, false, false, true]);
    expect(isAlone([3], 0)).toBe(true);
  });
});

describe("the address after sign-in", () => {
  it("keeps valid filters and drops everything else", () => {
    expect(viewPath("")).toBe("/");
    expect(viewPath("?business=7002&days=7&metric=cpa")).toBe("/?business=7002&days=7&metric=cpa");
    expect(viewPath("?next=https://evil.example&days=9&metric=cpa")).toBe("/?metric=cpa");
    expect(viewPath("//evil.example")).toBe("/");
  });
});

describe("axis values", () => {
  it("are round and cover the highest value", () => {
    expect(ticks(893)).toEqual([0, 250, 500, 750, 1000]);
    expect(ticks(0.0171)).toEqual([0, 0.005, 0.01, 0.015, 0.02]);
    expect(ticks(1000).at(-1)).toBe(1000);
    expect(ticks(0)).toEqual([0, 1]);
    for (const max of [0.31, 1, 7, 99, 101, 12_345, 987_654]) {
      const values = ticks(max);
      expect(values.at(-1)).toBeGreaterThanOrEqual(max);
      expect(values.length).toBeLessThanOrEqual(6);
    }
  });
});

describe("the period", () => {
  it("is cut out of the 28-day report for the shorter presets", () => {
    const long = report([]);
    long.range = withPrevious({ since: "2026-11-25", until: "2026-12-22" });
    const none = { since: null, until: null };
    expect(shownRange(long, { ...none, days: 28 })).toEqual(long.range);
    expect(shownRange(long, { ...none, days: 7 })).toEqual({
      since: "2026-12-16",
      until: "2026-12-22",
      previous: { since: "2026-12-09", until: "2026-12-15" },
    });
    // The two weeks before the last two weeks are also inside those 56 days.
    expect(shownRange(long, { ...none, days: 14 }).previous.since >= long.range.previous.since).toBe(true);
  });

  it("ignores dates in the address that make no sense", () => {
    expect(pickedRange({ since: "2026-12-01", until: "2026-12-05" })).not.toBeNull();
    expect(pickedRange({ since: "2026-12-01", until: null })).toBeNull();
    expect(pickedRange({ since: "2026-12-05", until: "2026-12-01" })).toBeNull();
    expect(pickedRange({ since: "yesterday", until: "2026-12-01" })).toBeNull();
    expect(rangeProblem({ since: "2026-09-01", until: "2026-12-01" })).toMatch("90 days");
    expect(rangeProblem({ since: "2026-09-03", until: "2026-12-01" })).toBeNull();
  });
});

describe("the selection", () => {
  const data = report([
    entry("act_1", [campaign("a", steady, steady), campaign("b", steady, steady, { status: "PAUSED" })]),
    entry("act_2", [campaign("c", steady, steady)], "TRY"),
    entry("act_3", null),
  ]);
  const choose = (filters: Partial<Parameters<typeof select>[1]>) =>
    select(data, { account: null, campaign: null, status: null, ...filters });
  const ids = (rows: CampaignRow[]) => rows.map(({ id }) => id);

  it("counts one campaign, but keeps listing the others", () => {
    const { counted, matching } = choose({ account: "act_1", campaign: "b" });
    expect(ids(counted)).toEqual(["b"]);
    expect(ids(matching)).toEqual(["a", "b"]);
  });

  it("filters by status, and drops a campaign that no longer matches", () => {
    const { counted, campaign } = choose({ status: "PAUSED", campaign: "a" });
    expect(campaign).toBeNull();
    expect(ids(counted)).toEqual(["b"]);
  });

  it("ignores ids that are not in the report", () => {
    expect(ids(choose({ account: "act_9", campaign: "zzz" }).counted)).toEqual(["a", "b", "c"]);
  });

  it("has no common currency when the accounts differ", () => {
    expect(choose({}).currency).toBeNull();
    expect(choose({ account: "act_2" }).currency).toBe("TRY");
    expect(choose({ status: "PAUSED" }).currency).toBe("EUR");
  });
});

describe("what changed", () => {
  const texts = (rows: Campaign[]) => findings(rows.map(row), range, "EUR").map(({ title, text }) => `${title} | ${text}`);

  it("explains a higher CPA with the price of a click", () => {
    const pricier = campaign("a", steady, { spend: 100, clicks: 50, conversions: 5 });
    expect(texts([pricier, campaign("b", steady, steady)])).toEqual([
      "Each conversion now costs €13.33 | Spend did not change and conversions fell 25% against the previous 7 days.",
      "Campaign a | CPA is up 100% to €20.00. CPC moved from €1.00 to €2.00.",
    ]);
  });

  it("explains a higher CPA with fewer conversions per click", () => {
    const weaker = campaign("a", steady, { spend: 100, clicks: 100, conversions: 5 });
    expect(texts([weaker, campaign("b", steady, steady)])[1]).toBe(
      "Campaign a | CPA is up 100% to €20.00. Conversions per click moved from 10.00% to 5.00%.",
    );
  });

  it("names the campaign that got cheaper and its share of the spend", () => {
    const better = campaign("a", steady, { spend: 100, clicks: 100, conversions: 20 });
    expect(texts([better, campaign("b", steady, { ...steady, spend: 300, conversions: 30 })])[1]).toBe(
      "Campaign a | CPA is down 50% to €5.00, on 25% of the spend.",
    );
  });

  it("leaves out campaigns with hardly any of the spend", () => {
    const tiny = campaign("t", { spend: 1, clicks: 1, conversions: 1 }, { spend: 4, clicks: 1, conversions: 1 });
    const texted = texts([tiny, campaign("b", steady, steady)]);
    expect(texted.join()).not.toContain("Campaign t");
  });

  it("does not make news out of noise", () => {
    expect(texts([campaign("a", steady, steady), campaign("b", steady, steady)])).toEqual([
      "Cost per conversion held at €10.00 | Spend did not change and conversions did not change against the previous 7 days.",
    ]);
  });

  it("says why a campaign has no CPA, and stays silent without data", () => {
    const film = campaign("f", awareness, awareness, { name: "Film", objective: "Awareness" });
    expect(texts([film])).toEqual(["Film | Its objective is awareness, so no conversions are counted and there is no CPA."]);
    expect(texts([])).toEqual([]);
  });
});
