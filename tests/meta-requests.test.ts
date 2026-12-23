import { describe, expect, it } from "vitest";
import { sharedCurrency, totals } from "@/lib/ads";
import { createMetaClient } from "@/server/meta/client";
import { fetchBusinesses, fetchCampaigns } from "@/server/meta/requests";

/** A client that answers by edge name, with { code } standing for an error. */
function clientFor(edges: Record<string, unknown[] | { code: number }>) {
  const urls: URL[] = [];
  const client = createMetaClient({
    token: "t",
    wait: async () => undefined,
    fetch: async (input) => {
      const url = new URL(String(input));
      urls.push(url);
      const answer = edges[url.pathname.split("/").slice(2).join("/")];
      return Array.isArray(answer)
        ? Response.json({ data: answer })
        : Response.json({ error: answer }, { status: 400 });
    },
  });
  return { client, urls };
}

const range = { since: "2026-12-01", until: "2026-12-03" };
const row = (id: string, date: string, extra: object = {}) => ({
  campaign_id: id,
  campaign_name: `Campaign ${id}`,
  objective: "OUTCOME_SALES",
  date_start: date,
  date_stop: date,
  spend: "10.50",
  impressions: "1000",
  clicks: "20",
  ...extra,
});

describe("businesses", () => {
  const account = (id: string) => ({ id, name: id, currency: "EUR", timezone_name: "Europe/Berlin" });
  const businesses = [{ id: "1", name: "One" }];

  it("list owned and managed accounts once each", async () => {
    const { client } = clientFor({
      "me/businesses": businesses,
      "1/owned_ad_accounts": [account("act_1"), account("act_2")],
      "1/client_ad_accounts": [account("act_2"), account("act_3")],
    });
    const [one] = await fetchBusinesses(client);
    expect(one.accounts.map(({ id }) => id)).toEqual(["act_1", "act_2", "act_3"]);
  });

  it("still show the owned accounts when the client list is not allowed", async () => {
    const edges = { "me/businesses": businesses, "1/owned_ad_accounts": [account("act_1")] };
    const denied = clientFor({ ...edges, "1/client_ad_accounts": { code: 200 } });
    expect((await fetchBusinesses(denied.client))[0]).toMatchObject({ accounts: [{ id: "act_1" }], blocked: false });

    // An expired token is not "no accounts". It has to be reported.
    const expired = clientFor({ ...edges, "1/client_ad_accounts": { code: 190 } });
    await expect(fetchBusinesses(expired.client)).rejects.toMatchObject({ problem: { kind: "token" } });
  });
});

describe("campaigns", () => {
  it("ask for one row per campaign and day, counted like Ads Manager", async () => {
    const { client, urls } = clientFor({ "act_1/campaigns": [], "act_1/insights": [] });
    await fetchCampaigns(client, "act_1", range);
    const query = Object.fromEntries(urls.find((url) => url.pathname.endsWith("insights"))!.searchParams);
    expect(query).toMatchObject({ level: "campaign", time_increment: "1", use_unified_attribution_setting: "true" });
    expect(JSON.parse(query.time_range)).toEqual(range);
  });

  it("turn Meta's text into numbers and fill days without delivery with zero", async () => {
    const { client } = clientFor({
      "act_1/campaigns": [{ id: "5", name: "Sale", objective: "OUTCOME_SALES", effective_status: "ACTIVE" }],
      "act_1/insights": [row("5", "2026-12-02", { actions: [{ action_type: "purchase", value: "3" }] })],
    });
    const [campaign] = await fetchCampaigns(client, "act_1", range);
    expect(campaign).toMatchObject({ name: "Sale", status: "ACTIVE", objective: "Sales", conversionEvent: "purchase" });
    expect(campaign.days).toEqual([
      { date: "2026-12-01", spend: 0, impressions: 0, clicks: 0, conversions: 0 },
      { date: "2026-12-02", spend: 10.5, impressions: 1000, clicks: 20, conversions: 3 },
      { date: "2026-12-03", spend: 0, impressions: 0, clicks: 0, conversions: 0 },
    ]);
  });

  it("count a purchase once, although Meta lists it under several names", async () => {
    const names = ["offsite_conversion.fb_pixel_purchase", "purchase", "omni_purchase"];
    const actions = names.map((action_type) => ({ action_type, value: "4" }));
    const { client } = clientFor({
      "act_1/campaigns": [{ id: "5", name: "Sale", objective: "OUTCOME_SALES" }],
      "act_1/insights": [row("5", "2026-12-01", { actions })],
    });
    const campaigns = await fetchCampaigns(client, "act_1", range);
    expect(totals(campaigns, range).conversions).toBe(4);
  });

  it("keep deleted campaigns that spent money, and tolerate new objectives and statuses", async () => {
    const { client } = clientFor({
      "act_1/campaigns": [{ id: "6", name: "New", objective: "OUTCOME_HOLOGRAMS", effective_status: "DREAMING" }],
      "act_1/insights": [row("5", "2026-12-01")],
    });
    const [added, deleted] = await fetchCampaigns(client, "act_1", range);
    expect(added).toMatchObject({ objective: "Holograms", status: "UNKNOWN", conversionEvent: null });
    expect(deleted).toMatchObject({ id: "5", name: "Campaign 5" });
    expect(totals([added, deleted], range).spend).toBe(10.5);
  });
});

describe("totals", () => {
  const day = (spend: number, impressions: number, clicks: number, conversions: number | null) => ({
    days: [{ date: "2026-12-01", spend, impressions, clicks, conversions }],
  });

  it("work out ratios from sums, not from averages", () => {
    const result = totals([day(100, 10_000, 100, 10), day(10, 100, 10, 1)], range);
    expect(result.ctr).toBeCloseTo(110 / 10_100); // the average would be 5.5%
    expect(result.cpc).toBe(1);
    expect(result.cpa).toBe(10);
  });

  it("leave campaigns without a conversion event out of the CPA", () => {
    expect(totals([day(100, 1000, 10, 5), day(900, 1000, 10, null)], range)).toMatchObject({ spend: 1000, cpa: 20 });
  });

  it("show no ratio instead of dividing by zero", () => {
    expect(totals([day(5, 0, 0, 0)], range)).toMatchObject({ ctr: null, cpc: null, cpa: null, conversions: 0 });
    expect(totals([day(5, 9, 1, null)], range)).toMatchObject({ conversions: null, cpa: null });
  });

  it("count only the days of the period", () => {
    expect(totals([day(5, 1, 1, 1)], { since: "2026-12-02", until: "2026-12-03" }).spend).toBe(0);
  });

  it("never add up different currencies", () => {
    expect(sharedCurrency([{ currency: "EUR" }, { currency: "EUR" }])).toBe("EUR");
    expect(sharedCurrency([{ currency: "EUR" }, { currency: "TRY" }])).toBeNull();
    expect(sharedCurrency([])).toBeNull();
  });
});
