import type { AdAccount, ComparedRange, Range } from "@/lib/ads";
import { coverageProblem, DEFAULT_DAYS, lastDays, lastFullDay, rangeProblem, withPrevious } from "@/lib/dates";
import type { AccountReport, BusinessList, Report, Source } from "@/lib/report";
import { createMetaClient } from "../meta/client";
import { isMetaError } from "../meta/errors";
import { fetchBusinesses, fetchCampaigns } from "../meta/requests";
import { createSampleGraph } from "../sample/graph";
import type { SampleProblem } from "../sample/problems";
import { createSnapshots } from "./snapshots";

/** The request itself is wrong. The message is safe to show. */
export class BadRequest extends Error {
  constructor(message: string, readonly status: 400 | 404 = 400) {
    super(message);
    this.name = "BadRequest";
  }
}

/** Not "instanceof", for the same reason as isMetaError. */
export function isBadRequest(error: unknown): error is BadRequest {
  return error instanceof Error && error.name === "BadRequest";
}

const SAMPLE_TOKEN = "sample";
const SAMPLE_OUTAGE_MS = 3 * 60 * 60 * 1000;

export function createAdsService({
  token,
  appSecret,
  sampleProblem,
  fetch,
  now = Date.now,
}: {
  token?: string;
  appSecret?: string;
  /** Makes the sample data fail, to see the error screens. Ignored with a real token. */
  sampleProblem?: SampleProblem;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
}) {
  // Decided once, by the setting alone. A failing live connection never falls
  // back to sample data, because invented numbers could pass for real ones.
  const source: Source = token ? "live" : "sample";
  const clock = () => new Date(now());
  const client = token
    ? createMetaClient({ token, appSecret, fetch })
    : createMetaClient({ token: SAMPLE_TOKEN, fetch: createSampleGraph({ now: clock, problem: sampleProblem }) });
  const snapshots = createSnapshots(now);

  async function getBusinesses({ refresh = false } = {}): Promise<BusinessList> {
    const { data, problem } = await snapshots.read("businesses", () => fetchBusinesses(client), { refresh });
    return { source, businesses: data, problem: problem ?? null };
  }

  async function getReport(businessId: string, asked: Partial<Range>, { refresh = false } = {}): Promise<Report> {
    const { businesses } = await getBusinesses({ refresh });
    // Ids from the address bar are only used after they were found in this list.
    const business = businesses.find((candidate) => candidate.id === businessId);
    if (!business) throw new BadRequest("This business does not exist or is not shared with you.", 404);

    const range = withPrevious(chooseRange(asked, business.accounts, clock()));
    // One blocked account must not hide the others.
    const accounts = await Promise.all(business.accounts.map((account) => readAccount(account, range, refresh)));
    return {
      source,
      business: { id: business.id, name: business.name },
      range,
      createdAt: now(), // after the data, so its age is never negative
      accounts,
    };
  }

  async function readAccount(account: AdAccount, range: ComparedRange, refresh: boolean): Promise<AccountReport> {
    // One request covers both periods, which saves half of the rate limit.
    const period = { since: range.previous.since, until: range.until };
    const key = `${account.id} ${period.since} ${period.until}`;
    if (source === "sample") await rememberSample(key, account, period);

    try {
      const { data, savedAt, problem } = await snapshots.read(
        key,
        () => fetchCampaigns(client, account.id, period),
        { refresh },
      );
      return { account, campaigns: data, savedAt, problem: problem ?? null };
    } catch (error) {
      if (!isMetaError(error)) throw error;
      return { account, campaigns: null, savedAt: null, problem: error.problem };
    }
  }

  /** Gives rate-limited sample accounts the data they had before the limit hit. */
  async function rememberSample(key: string, account: AdAccount, period: Range) {
    if (snapshots.has(key)) return;
    const limited = await fetchCampaigns(client, account.id, period).then(
      () => false,
      (error: unknown) => isMetaError(error) && error.problem.kind === "rate_limit",
    );
    if (!limited) return;
    const before = createMetaClient({
      token: SAMPLE_TOKEN,
      fetch: createSampleGraph({ now: clock, rateLimits: false }),
    });
    snapshots.seed(key, await fetchCampaigns(before, account.id, period), now() - SAMPLE_OUTAGE_MS);
  }

  return { source, getBusinesses, getReport };
}

function chooseRange(asked: Partial<Range>, accounts: AdAccount[], now: Date): Range {
  if (asked.since === undefined && asked.until === undefined) {
    return lastDays(lastFullDay(accounts.map((account) => account.timeZone), now), DEFAULT_DAYS);
  }
  const range = { since: asked.since ?? "", until: asked.until ?? "" };
  const problem = rangeProblem(range) ?? coverageProblem(range, now);
  if (problem) throw new BadRequest(problem);
  return range;
}
