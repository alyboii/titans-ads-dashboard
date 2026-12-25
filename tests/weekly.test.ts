import { describe, expect, it } from "vitest";
import { totals, type AdAccount, type Campaign } from "@/lib/ads";
import { eachDay, withPrevious } from "@/lib/dates";
import type { AccountReport, Report } from "@/lib/report";
import { weekly } from "@/lib/weekly";

const range = withPrevious({ since: "2026-11-27", until: "2026-12-24" });
const week = { since: "2026-12-18", until: "2026-12-24" };

function campaign(id: string, spend: (date: string) => number): Campaign {
  const days = eachDay({ since: range.previous.since, until: range.until });
  return {
    id,
    name: `Campaign ${id}`,
    objective: "Sales",
    status: "ACTIVE",
    conversionEvent: "purchase",
    days: days.map((date) => ({ date, spend: spend(date), impressions: 1000, clicks: 100, conversions: 10 })),
  };
}
function entry(id: string, campaigns: Campaign[] | null, extra: Partial<AccountReport> = {}, currency = "EUR"): AccountReport {
  const account: AdAccount = { id, name: `Account ${id}`, currency, timeZone: "Europe/Berlin" };
  return { account, campaigns, savedAt: 5, problem: campaigns ? null : { kind: "permission" }, ...extra };
}
const report = (...accounts: AccountReport[]): Report => ({
  source: "sample",
  business: { id: "1", name: "One" },
  range,
  createdAt: 10,
  accounts,
});

describe("the weekly report", () => {
  it("covers the last seven full days and the seven before them", () => {
    const data = campaign("a", (date) => (date >= week.since ? 200 : date >= "2026-12-11" ? 100 : 9999));
    const { range, numbers, title } = weekly(report(entry("a", [data])), null);
    expect(range).toEqual({ ...week, previous: { since: "2026-12-11", until: "2026-12-17" } });
    expect(title).toBe("One");
    expect(numbers!.now).toEqual(totals([data], week));
    expect(numbers!.now.spend).toBe(1400);
    expect(numbers!.before.spend).toBe(700);
    expect(numbers!.verdict.title).toBe("Each conversion now costs €20.00, 100.0% more than before");
  });

  it("lists the biggest campaign first and leaves out those without spend", () => {
    const old = campaign("old", (date) => (date < "2026-12-11" ? 50 : 0));
    const { numbers } = weekly(report(entry("a", [campaign("small", () => 1), old, campaign("big", () => 9)])), null);
    expect(numbers!.campaigns.map(({ campaign }) => campaign.id)).toEqual(["big", "small"]);
  });

  it("can cover one account", () => {
    const both = report(entry("a", [campaign("a", () => 1)]), entry("b", [campaign("b", () => 2)]));
    const { title, numbers } = weekly(both, "b");
    expect(title).toBe("Account b");
    expect(numbers!.now.spend).toBe(14);
  });

  it("names the accounts that are missing and says when numbers are old", () => {
    const old = entry("b", [campaign("b", () => 2)], { savedAt: 3, problem: { kind: "rate_limit" } });
    const result = weekly(report(entry("a", null), old), null);
    expect(result.missing).toEqual([{ name: "Account a", problem: { kind: "permission" } }]);
    expect(result.oldSince).toBe(3);
    expect(weekly(report(entry("a", [campaign("a", () => 1)])), null).oldSince).toBeNull();
  });

  it("does not add up different currencies", () => {
    const mixed = report(entry("a", [campaign("a", () => 1)]), entry("b", [campaign("b", () => 1)], {}, "GBP"));
    expect(weekly(mixed, null)).toMatchObject({ numbers: null, mixedCurrencies: true });
    expect(weekly(mixed, "b").numbers!.currency).toBe("GBP");
  });

  it("says so when there is nothing to report", () => {
    expect(weekly(report(entry("a", [campaign("a", () => 0)])), null)).toMatchObject({ numbers: null, mixedCurrencies: false });
  });
});
