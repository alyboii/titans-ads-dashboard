import { createHmac } from "node:crypto";
import { z } from "zod";
import { classify, isMetaError, MetaError } from "./errors";

export const GRAPH_URL = "https://graph.facebook.com/v27.0";
const TIMEOUT_MS = 20_000;
const RETRY_DELAYS_MS = [500, 1500];
const RETRY_WITHIN_MS = 5_000;
const MAX_PAGES = 60;

const errorSchema = z.object({
  error: z.object({
    code: z.number().optional(),
    error_subcode: z.number().optional(),
    fbtrace_id: z.string().optional(),
  }),
});

const pageSchema = z.object({
  data: z.array(z.unknown()),
  paging: z
    .object({ cursors: z.object({ after: z.string() }).partial().optional(), next: z.string().optional() })
    .optional(),
});

const usageSchema = z.record(
  z.string(),
  z.array(z.object({ estimated_time_to_regain_access: z.number().optional() })),
);

type Params = Record<string, string>;
type Options = {
  token: string;
  appSecret?: string;
  /** The sample data and the tests replace this. Everything else stays the same. */
  fetch?: typeof fetch;
  wait?: (ms: number) => Promise<unknown>;
};

export type MetaClient = ReturnType<typeof createMetaClient>;

/**
 * Talks to the Meta Graph API. It can only read: there is no way to pass a
 * method, so no code in this app can change a campaign or a budget.
 */
export function createMetaClient({
  token,
  appSecret,
  fetch: send = fetch,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: Options) {
  // Proves to Meta that the token is used by our own server.
  const proof = appSecret && createHmac("sha256", appSecret).update(token).digest("hex");

  async function requestOnce(path: string, params: Params): Promise<unknown> {
    const url = new URL(`${GRAPH_URL}/${path}`);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    if (proof) url.searchParams.set("appsecret_proof", proof);

    let response: Response;
    let body: unknown;
    try {
      response = await send(url, {
        method: "GET",
        // A header, not a URL parameter, so the token stays out of access logs.
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        // Never carry the token along to another address.
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = await response.json().catch(() => undefined);
    } catch (error) {
      throw new MetaError({ kind: "unavailable", reason: failureCode(error) });
    }

    const failure = errorSchema.safeParse(body);
    if (response.ok && !failure.success) return body;

    const { code, error_subcode, fbtrace_id } = failure.data?.error ?? {};
    const kind = classify(code, error_subcode, response.status);
    throw new MetaError({
      kind,
      code,
      traceId: fbtrace_id,
      ...(kind === "rate_limit" && { retryAfterMinutes: minutesToWait(response.headers) }),
    });
  }

  async function request(path: string, params: Params): Promise<unknown> {
    const started = Date.now();
    for (let attempt = 0; ; attempt++) {
      try {
        return await requestOnce(path, params);
      } catch (error) {
        // Only quick failures are worth another try. After a long timeout the
        // visitor has waited enough, and repeating a request that hit a rate
        // limit would make the limit last longer.
        const delay = RETRY_DELAYS_MS[attempt];
        const retry = isMetaError(error) && error.problem.kind === "unavailable" && Date.now() - started < RETRY_WITHIN_MS;
        if (!retry || delay === undefined) throw error;
        await wait(delay);
      }
    }
  }

  /** Reads every page of a list and checks each item against the schema. */
  async function getAll<T>(path: string, params: Params, item: z.ZodType<T>): Promise<T[]> {
    const items: T[] = [];
    let after: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const body = await request(path, after ? { ...params, after } : params);
      const result = pageSchema.extend({ data: z.array(item) }).safeParse(body);
      if (!result.success) throw new MetaError({ kind: "unexpected" });
      items.push(...result.data.data);

      // Meta says to stop when "next" is gone, not when a page looks short.
      // We only use it as a signal: the link itself can contain the token.
      const { paging } = result.data;
      after = paging?.next ? paging.cursors?.after : undefined;
      if (!after) return items;
    }
    throw new MetaError({ kind: "too_much_data" });
  }

  return { getAll };
}

/** Only the short code. The full error could repeat parts of the request. */
function failureCode(error: unknown): string {
  const { cause } = error as { cause?: { code?: unknown } };
  if (typeof cause?.code === "string") return cause.code;
  return error instanceof Error ? error.name : "unknown";
}

function minutesToWait(headers: Headers): number | undefined {
  try {
    const usage = usageSchema.parse(JSON.parse(headers.get("x-business-use-case-usage") ?? ""));
    const minutes = Object.values(usage).flat().map((entry) => entry.estimated_time_to_regain_access ?? 0);
    return Math.max(0, ...minutes) || undefined;
  } catch {
    return undefined;
  }
}
