import {
  createLoader,
  createSerializer,
  parseAsBoolean,
  parseAsNumberLiteral,
  parseAsString,
  parseAsStringLiteral,
  type inferParserType,
} from "nuqs/server";
import type { CampaignStatus, ComparedRange, Range } from "./ads";
import { DEFAULT_DAYS, lastDays, rangeProblem, withPrevious } from "./dates";
import { METRICS } from "./metrics";
import type { Report } from "./report";

export const PRESETS = [7, 14, 28] as const;
export const STATUS_LABELS = {
  ACTIVE: "Active",
  PAUSED: "Paused",
  WITH_ISSUES: "With issues",
  IN_PROCESS: "In process",
  ARCHIVED: "Archived",
  DELETED: "Deleted",
  UNKNOWN: "Unknown",
} as const satisfies Record<CampaignStatus, string>;

/** The filters live in the address, so a view can be reloaded, shared and undone with Back. */
export const filterParsers = {
  business: parseAsString,
  account: parseAsString,
  campaign: parseAsString,
  status: parseAsStringLiteral(Object.keys(STATUS_LABELS) as CampaignStatus[]),
  days: parseAsNumberLiteral(PRESETS).withDefault(DEFAULT_DAYS),
  since: parseAsString,
  until: parseAsString,
  compare: parseAsBoolean.withDefault(true),
  /** Not set: the chart shows CPA, the subject of the headline, or spend if there is no CPA. */
  metric: parseAsStringLiteral(METRICS.map(({ key }) => key)),
};

export type Filters = inferParserType<typeof filterParsers>;

/** Reads the filters out of an address. Values that are not valid count as not set. */
export const loadFilters = createLoader(filterParsers);
const serialize = createSerializer(filterParsers);

/** The dashboard address for a query string from outside. Only filters with a valid value are kept. */
export const viewPath = (search: string): string => serialize("/", loadFilters(search));

/** The address of the dashboard or the weekly report for a business and one or all of its accounts. */
export const reportPath = (path: "/" | "/weekly", business: string, account: string | null): string =>
  serialize(path, { business, account });

/** The dates someone picked, or null for "the last N days". Broken dates count as not picked. */
export function pickedRange({ since, until }: Pick<Filters, "since" | "until">): Range | null {
  if (since === null || until === null) return null;
  return rangeProblem({ since, until }) ? null : { since, until };
}

/**
 * The 28-day report already holds the shorter periods and what came before
 * them. Cutting them out of it saves a request to Meta for every click.
 */
export function shownRange(report: Report, filters: Pick<Filters, "days" | "since" | "until">): ComparedRange {
  return pickedRange(filters) ? report.range : withPrevious(lastDays(report.range.until, filters.days));
}
