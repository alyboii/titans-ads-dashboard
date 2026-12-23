import { z } from "zod";
import type { AdAccount, Business, Campaign, CampaignStatus, Range } from "@/lib/ads";
import { eachDay } from "@/lib/dates";
import type { MetaClient } from "./client";
import { isMetaError } from "./errors";

// Meta sends most numbers as text, for example "spend": "5339.5".
const number = z.coerce.number().refine(Number.isFinite);

const businessSchema = z.object({ id: z.string(), name: z.string() });
const accountSchema = z.object({
  id: z.string().regex(/^act_\d+$/),
  name: z.string().optional(),
  currency: z.string().length(3),
  timezone_name: z.string(),
});
const campaignSchema = z.object({
  id: z.string(),
  name: z.string(),
  objective: z.string().optional(),
  effective_status: z.string().optional(),
});
const insightSchema = z.object({
  campaign_id: z.string(),
  campaign_name: z.string().optional(),
  objective: z.string().optional(),
  date_start: z.string(),
  spend: number.default(0),
  impressions: number.default(0),
  clicks: number.default(0),
  actions: z.array(z.object({ action_type: z.string(), value: number })).default([]),
});
type Insight = z.infer<typeof insightSchema>;

const STATUSES = ["ACTIVE", "PAUSED", "WITH_ISSUES", "IN_PROCESS", "ARCHIVED", "DELETED"] as const;

type Objective = {
  label: string;
  event: Campaign["conversionEvent"];
  /** Most complete type first. Meta reports one purchase under several names. */
  actionTypes: string[];
};
const none = (label: string): Objective => ({ label, event: null, actionTypes: [] });
const sales: Objective = {
  label: "Sales",
  event: "purchase",
  actionTypes: ["omni_purchase", "purchase", "offsite_conversion.fb_pixel_purchase"],
};
const leads: Objective = {
  label: "Leads",
  event: "lead",
  actionTypes: ["lead", "onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead"],
};
const app: Objective = {
  label: "App promotion",
  event: "app install",
  actionTypes: ["omni_app_install", "mobile_app_install", "app_install"],
};

/** Which result a campaign is paid to bring in. Older objective names still exist. */
const OBJECTIVES: Record<string, Objective> = {
  OUTCOME_SALES: sales,
  CONVERSIONS: sales,
  PRODUCT_CATALOG_SALES: sales,
  OUTCOME_LEADS: leads,
  LEAD_GENERATION: leads,
  OUTCOME_APP_PROMOTION: app,
  APP_INSTALLS: app,
  OUTCOME_AWARENESS: none("Awareness"),
  BRAND_AWARENESS: none("Awareness"),
  REACH: none("Awareness"),
  OUTCOME_TRAFFIC: none("Traffic"),
  LINK_CLICKS: none("Traffic"),
  OUTCOME_ENGAGEMENT: none("Engagement"),
};

/** All businesses the token can see, each with the ad accounts it owns or manages. */
export async function fetchBusinesses(client: MetaClient): Promise<Business[]> {
  const businesses = await client.getAll("me/businesses", { fields: "id,name", limit: "100" }, businessSchema);
  return Promise.all(
    businesses.map(async ({ id, name }) => ({ id, name, ...(await fetchAccounts(client, id)) })),
  );
}

async function fetchAccounts(client: MetaClient, businessId: string): Promise<Pick<Business, "accounts" | "blocked">> {
  const params = { fields: "id,name,currency,timezone_name", limit: "100" };
  const lists = await Promise.allSettled([
    client.getAll(`${businessId}/owned_ad_accounts`, params, accountSchema),
    client.getAll(`${businessId}/client_ad_accounts`, params, accountSchema),
  ]);

  const accounts = new Map<string, AdAccount>();
  for (const list of lists) {
    if (list.status === "rejected") {
      // Being allowed to see only one of the two lists is normal.
      const denied = isMetaError(list.reason) && list.reason.problem.kind === "permission";
      if (denied) continue;
      throw list.reason;
    }
    for (const account of list.value) {
      accounts.set(account.id, {
        id: account.id,
        name: account.name || account.id,
        currency: account.currency,
        timeZone: account.timezone_name,
      });
    }
  }
  return { accounts: [...accounts.values()], blocked: lists.every(({ status }) => status === "rejected") };
}

/** Campaigns of one ad account with their numbers for each day of the period. */
export async function fetchCampaigns(client: MetaClient, accountId: string, range: Range): Promise<Campaign[]> {
  const [campaigns, insights] = await Promise.all([
    client.getAll(
      `${accountId}/campaigns`,
      { fields: "id,name,objective,effective_status", limit: "200" },
      campaignSchema,
    ),
    client.getAll(
      `${accountId}/insights`,
      {
        level: "campaign",
        fields: "campaign_id,campaign_name,objective,spend,impressions,clicks,actions",
        time_range: JSON.stringify({ since: range.since, until: range.until }),
        time_increment: "1",
        // Counts conversions the way Ads Manager does.
        use_unified_attribution_setting: "true",
        limit: "500",
      },
      insightSchema,
    ),
  ]);

  const rowsByCampaign = new Map<string, Insight[]>();
  for (const row of insights) {
    const rows = rowsByCampaign.get(row.campaign_id);
    if (rows) rows.push(row);
    else rowsByCampaign.set(row.campaign_id, [row]);
  }

  // Meta leaves deleted campaigns out of the list, but their money was spent.
  // Keeping them makes the totals match Ads Manager.
  const listed = new Set(campaigns.map((campaign) => campaign.id));
  const unlisted = [...rowsByCampaign].flatMap(([id, [first]]) =>
    listed.has(id) ? [] : [{ id, name: first.campaign_name ?? id, objective: first.objective }],
  );

  const dates = eachDay(range);
  return [...campaigns, ...unlisted].map((campaign) =>
    toCampaign(campaign, rowsByCampaign.get(campaign.id) ?? [], dates),
  );
}

function toCampaign(raw: z.infer<typeof campaignSchema>, rows: Insight[], dates: string[]): Campaign {
  const objective = OBJECTIVES[raw.objective ?? ""] ?? none(readable(raw.objective));
  // One type for the whole period, so the same purchase is never counted twice.
  const actionType = objective.actionTypes.find((type) =>
    rows.some((row) => row.actions.some((action) => action.action_type === type)),
  );
  const rowByDate = new Map(rows.map((row) => [row.date_start, row]));

  return {
    id: raw.id,
    name: raw.name,
    objective: objective.label,
    status: STATUSES.find((status) => status === raw.effective_status) ?? ("UNKNOWN" satisfies CampaignStatus),
    conversionEvent: objective.event,
    days: dates.map((date) => {
      // Days without delivery have no row. They count as zero.
      const row = rowByDate.get(date);
      const result = row?.actions.find((action) => action.action_type === actionType);
      return {
        date,
        spend: row?.spend ?? 0,
        impressions: row?.impressions ?? 0,
        clicks: row?.clicks ?? 0,
        conversions: objective.event ? (result?.value ?? 0) : null,
      };
    }),
  };
}

function readable(objective = "Other"): string {
  const words = objective.replace(/^OUTCOME_/, "").replaceAll("_", " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
