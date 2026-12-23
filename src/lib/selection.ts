import { sharedCurrency, type AdAccount, type Campaign } from "./ads";
import type { Filters } from "./filters";
import type { AccountReport, Report } from "./report";

export type CampaignRow = Campaign & { account: AdAccount };

export type Selection = {
  /** The chosen account, or null for all accounts of the business. */
  account: AccountReport | null;
  /** Every campaign of the chosen account or accounts. */
  all: CampaignRow[];
  /** Those with the chosen status. The table lists these. */
  matching: CampaignRow[];
  /** The chosen campaign, or null. */
  campaign: CampaignRow | null;
  /** What the numbers and the chart add up: one campaign, or all matching ones. */
  counted: CampaignRow[];
  /** Null if the accounts use different currencies, which cannot be added up. */
  currency: string | null;
};

/** Applies the filters. Ids that do not exist in this report are ignored. */
export function select(
  report: Report,
  filters: Pick<Filters, "account" | "campaign" | "status">,
): Selection {
  const account = report.accounts.find(({ account }) => account.id === filters.account) ?? null;
  const accounts = account ? [account] : report.accounts;
  const all = accounts.flatMap(({ account, campaigns }) =>
    (campaigns ?? []).map((campaign) => ({ ...campaign, account })),
  );
  const matching = filters.status ? all.filter(({ status }) => status === filters.status) : all;
  const campaign = matching.find(({ id }) => id === filters.campaign) ?? null;
  const counted = campaign ? [campaign] : matching;
  return { account, all, matching, campaign, counted, currency: sharedCurrency(counted.map((row) => row.account)) };
}
