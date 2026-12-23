import { countDays, eachDay, firstDay, lastFullDay } from "@/lib/dates";
import { GRAPH_URL } from "../meta/client";
import { PROBLEM_ANSWERS, type SampleProblem } from "./problems";
import { SAMPLE_BUSINESSES, type SampleAccount, type SampleCampaign } from "./data";

const TREND_START = 28; // days ago
const TREND_FULL = 20;
const PAGE_SIZE = 100; // small on purpose, so paging is really used
const WEEKDAY = [1.08, 0.94, 0.95, 0.97, 1, 1.06, 1.12]; // Sunday first

const accounts = SAMPLE_BUSINESSES.flatMap((business) => [...business.owned, ...business.client]);

/**
 * Stands in for graph.facebook.com. It answers the same requests with the same
 * JSON, paging, status codes and errors, so sample data takes exactly the same
 * path through the app as real data. Only the network call is replaced.
 */
export function createSampleGraph({
  now = () => new Date(),
  rateLimits = true,
  problem,
}: { now?: () => Date; rateLimits?: boolean; problem?: SampleProblem } = {}): typeof fetch {
  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if ((init?.method ?? "GET") !== "GET" || !url.href.startsWith(`${GRAPH_URL}/`)) {
      throw new Error("The sample data only answers GET requests to the Meta Graph API.");
    }
    if (problem) return failure(PROBLEM_ANSWERS[problem].status, PROBLEM_ANSWERS[problem].error);

    const [id, edge] = url.href.slice(GRAPH_URL.length + 1).split("?")[0].split("/");

    if (id === "me" && edge === "businesses") {
      return list(SAMPLE_BUSINESSES.map(({ id, name }) => ({ id, name })), url);
    }
    const business = SAMPLE_BUSINESSES.find((candidate) => candidate.id === id);
    if (business?.blocked) {
      return failure(403, {
        message: "(#200) Requires business_management permission to manage the object",
        type: "OAuthException",
        code: 200,
      });
    }
    if (business && edge === "owned_ad_accounts") return list(business.owned.map(toGraphAccount), url);
    if (business && edge === "client_ad_accounts") return list(business.client.map(toGraphAccount), url);

    const account = accounts.find((candidate) => candidate.id === id);
    if (!account || (edge !== "campaigns" && edge !== "insights")) {
      return failure(400, { message: "Unsupported get request.", type: "GraphMethodException", code: 100, error_subcode: 33 });
    }
    if (account.situation === "no_permission") {
      return failure(403, {
        message: "(#200) Ad account owner has NOT grant ads_management or ads_read permission",
        type: "OAuthException",
        code: 200,
      });
    }
    if (account.situation === "rate_limited" && rateLimits) {
      const usage = { [id]: [{ type: "ads_insights", call_count: 100, total_cputime: 40, total_time: 40, estimated_time_to_regain_access: 12 }] };
      return failure(
        400,
        { message: "(#80000) There have been too many calls from this ad-account. Wait a bit and try again.", type: "OAuthException", code: 80000, error_subcode: 2446079 },
        { "x-business-use-case-usage": JSON.stringify(usage) },
      );
    }

    if (edge === "campaigns") {
      return list(
        account.campaigns.map(({ id, name, objective, status }) => ({ id, name, objective, effective_status: status })),
        url,
      );
    }
    return list(insights(account, url, now()), url);
  };
}

const toGraphAccount = ({ id, name, timeZone }: SampleAccount) => ({
  id,
  name,
  currency: "EUR",
  timezone_name: timeZone,
});

function insights(account: SampleAccount, url: URL, now: Date) {
  const { since, until } = JSON.parse(url.searchParams.get("time_range") ?? "{}") as { since: string; until: string };
  const newest = lastFullDay([account.timeZone], now);
  const oldest = firstDay(now);
  return account.campaigns.flatMap((campaign) =>
    eachDay({ since, until })
      .filter((date) => date >= oldest && date <= newest)
      .flatMap((date) => insight(campaign, date, countDays({ since: date, until: newest }) - 1)),
  );
}

function insight(campaign: SampleCampaign, date: string, daysAgo: number) {
  // Like Meta, no row at all on days without delivery.
  if (campaign.stopped !== undefined && daysAgo < campaign.stopped) return [];

  const random = seeded(`${campaign.id} ${date}`);
  const around = (spread: number) => 1 + (random() - 0.5) * spread;
  const progress = Math.min(1, Math.max(0, (TREND_START - daysAgo) / (TREND_START - TREND_FULL)));
  const trend = (key: keyof NonNullable<SampleCampaign["trend"]>) =>
    campaign[key] * (1 + ((campaign.trend?.[key] ?? 1) - 1) * progress);

  const spend = trend("spend") * WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()] * around(0.24);
  const impressions = Math.round((spend / (trend("cpm") * around(0.14))) * 1000);
  const clicks = Math.round(impressions * trend("ctr") * around(0.16));
  const results = Math.round(clicks * trend("conversionRate") * around(0.34));

  return [
    {
      campaign_id: campaign.id,
      campaign_name: campaign.name,
      objective: campaign.objective,
      spend: spend.toFixed(2),
      impressions: String(impressions),
      clicks: String(clicks),
      actions: actions(campaign.objective, clicks, results),
      date_start: date,
      date_stop: date,
    },
  ];
}

/** Meta lists the same purchase under several names. Adding them up would be wrong. */
function actions(objective: string, clicks: number, results: number) {
  const names: Record<string, string[]> = {
    OUTCOME_SALES: ["offsite_conversion.fb_pixel_purchase", "purchase", "omni_purchase"],
    OUTCOME_LEADS: ["offsite_conversion.fb_pixel_lead", "lead"],
    OUTCOME_APP_PROMOTION: ["mobile_app_install", "omni_app_install"],
  };
  return [
    { action_type: "link_click", value: String(Math.round(clicks * 0.8)) },
    ...(results ? (names[objective] ?? []).map((action_type) => ({ action_type, value: String(results) })) : []),
  ];
}

function list(items: unknown[], url: URL): Response {
  const start = Number(atob(url.searchParams.get("after") ?? "") || 0);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 25), PAGE_SIZE);
  const data = items.slice(start, start + limit);
  if (!data.length) return Response.json({ data });

  const end = start + data.length;
  const next = new URL(url);
  next.searchParams.set("after", btoa(String(end)));
  return Response.json({
    data,
    paging: {
      cursors: { before: btoa(String(start)), after: btoa(String(end)) },
      ...(end < items.length && { next: next.href }),
    },
  });
}

function failure(status: number, error: Record<string, unknown>, headers?: HeadersInit): Response {
  return Response.json({ error: { ...error, fbtrace_id: "SampleTrace" } }, { status, headers });
}

/** The same campaign and day always give the same numbers. */
function seeded(text: string): () => number {
  let state = 2166136261;
  for (const letter of text) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
