import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Report } from "@/lib/report";
import type { Summary } from "@/lib/summary";
import { createAdsService } from "@/server/ads/service";
import { createClaude } from "@/server/summary/claude";
import { SummaryError } from "@/server/summary/errors";
import { summaryFacts } from "@/server/summary/facts";
import { createGemini } from "@/server/summary/gemini";
import { inventedFigures } from "@/server/summary/numbers";
import { createSummaries } from "@/server/summary/service";

const NOW = Date.parse("2026-12-23T12:00:00Z");
const everything = { account: null, campaign: null, status: null, days: 28, since: null, until: null } as const;
const service = createAdsService({ now: () => NOW });
const load = (business = "7001"): Promise<Report> => service.getReport(business, {});

let logged: string;
beforeEach(() => {
  logged = "";
  vi.spyOn(console, "warn").mockImplementation((...args) => void (logged += JSON.stringify(args)));
});
afterEach(() => void vi.restoreAllMocks());

describe("the facts for the model", () => {
  it("are finished figures with the direction already worked out", async () => {
    const facts = summaryFacts(await load(), everything)!;
    expect(facts.view).toBe("All ad accounts of Velora Fitness");
    expect(facts.period).toBe("25 Nov to 22 Dec 2026, 28 days");
    expect(facts.totals.CPA).toMatch(/^€\d+\.\d\d, was €\d+\.\d\d, (up|down) \d+\.\d%$/);
    expect(facts.campaigns[0]).toHaveProperty("shareOfSpend");
  });

  it("follow the filters", async () => {
    const report = await load();
    const [first] = report.accounts[1].campaigns!;
    const facts = summaryFacts(report, { ...everything, account: report.accounts[1].account.id, campaign: first.id, days: 7 })!;
    expect(facts.view).toBe(`The campaign ${first.name}`);
    expect(facts.campaigns).toHaveLength(1);
    expect(facts.accountsWithoutData).toEqual([]);
    expect(facts.period).toContain("7 days");
  });

  it("name the accounts that are missing", async () => {
    expect(summaryFacts(await load(), everything)!.accountsWithoutData).toEqual(["Velora PL"]);
  });

  it("do not exist for currencies that cannot be added up, or without campaigns", async () => {
    const report = structuredClone(await load());
    report.accounts[1].account.currency = "TRY";
    expect(summaryFacts(report, everything)).toBeNull();
    expect(summaryFacts({ ...report, accounts: [] }, everything)).toBeNull();
  });
});

describe("the check of the model's figures", () => {
  const facts = '{"CPA":"€11.15, was €7.92, up 40.7%","Spend":"€15,594","Impressions":"1,880,000"}';
  it.each([
    ["CPA rose 40.7% to €11.15, from €7.92.", []],
    ["CPA rose 41% to €11.15.", []], // rounded correctly
    ["Spend was €15,594, with 1880000 impressions.", []],
    ["CPA rose 40% to €11.15.", ["40%"]],
    ["41 conversions", ["41"]], // a count, but the data has a percentage
    ["CPA is €11.2 and spend about €15.6K.", ["11.2", "15.6K"]],
    ["Nothing moved.", []],
  ])("%s", (text, invented) => expect(inventedFigures(text, facts)).toEqual(invented));
});

describe("asking Claude", () => {
  const good: Summary = { headline: "Costs are up", text: "CPA rose.", checks: ["Look at the audience."] };
  const message = (content: unknown, stop_reason = "end_turn") =>
    Response.json({
      id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-6", stop_reason, stop_sequence: null,
      content: content === null ? [] : [{ type: "text", text: typeof content === "string" ? content : JSON.stringify(content) }],
      usage: { input_tokens: 1, output_tokens: 1 },
    });
  const refusal = (status: number) =>
    // The header stops the SDK from waiting and trying again.
    Response.json({ type: "error", error: { type: "error", message: "no" } }, { status, headers: { "x-should-retry": "false" } });

  async function ask(...answers: (() => Response)[]) {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => (answers.length > 1 ? answers.shift()! : answers[0])());
    const facts = summaryFacts(await load(), everything)!;
    const result = await createClaude({ apiKey: "secret-key", fetch })(facts).catch((error: unknown) => error);
    return { fetch, result, facts };
  }

  it("sends the figures and rules, and the key only as a header", async () => {
    const { fetch, result, facts } = await ask(() => message(good));
    expect(result).toEqual(good);
    const [url, init] = fetch.mock.calls[0];
    const body = JSON.parse(init!.body as string);
    expect(String(url)).not.toContain("secret-key");
    expect(init!.body).not.toContain("secret-key");
    expect(new Headers(init!.headers).get("authorization")).toBe("Bearer secret-key");
    expect(body).toMatchObject({ model: "claude-opus-5-6", fallbacks: "default", output_config: { effort: "low", format: { type: "json_schema" } } });
    expect(JSON.parse(body.messages[0].content)).toEqual(facts);
  });

  it("asks once more after an invented figure, and keeps the correct answer", async () => {
    const { fetch, result } = await ask(() => message({ ...good, text: "CPA rose 987%." }), () => message(good));
    expect(result).toEqual(good);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["figures are wrong twice", () => message({ ...good, checks: ["Lower it by 987%."] }), "unusable"],
    ["the request is declined", () => message(null, "refusal"), "unusable"],
    ["the request is declined halfway", () => message(good, "refusal"), "unusable"],
    ["the answer is cut off", () => message('{"headline":"Cos', "max_tokens"), "unusable"],
    ["the key is wrong", () => refusal(401), "setup"],
    ["the account has no credit", () => refusal(400), "setup"],
    ["there are too many requests", () => refusal(429), "busy"],
    ["Claude is overloaded", () => refusal(529), "busy"],
  ])("gives a reason when %s", async (_, answer, problem) => {
    const { result } = await ask(answer);
    expect(result).toBeInstanceOf(SummaryError);
    expect(result).toMatchObject({ problem });
    expect(logged).not.toContain("secret-key");
    expect(logged).not.toContain("Cos");
  });
});

describe("asking Gemini", () => {
  const good: Summary = { headline: "Costs are up", text: "CPA rose.", checks: ["Look at the audience."] };
  const interaction = (content: unknown, status = "completed") =>
    Response.json({
      id: "int_1",
      status,
      steps: [
        { type: "thought", signature: "abc" },
        { type: "model_output", content: [{ type: "text", text: typeof content === "string" ? content : JSON.stringify(content) }] },
      ],
    });
  const refusal = (status: number, code: string) => Response.json({ error: { code, message: "no" } }, { status });

  async function ask(...answers: (() => Response)[]) {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => (answers.length > 1 ? answers.shift()! : answers[0])());
    const facts = summaryFacts(await load(), everything)!;
    const result = await createGemini({ apiKey: "secret-key", fetch, retryDelay: 0 })(facts).catch((error: unknown) => error);
    return { fetch, result, facts };
  }

  it("sends the figures and rules, the key only as a header, and asks Google not to keep them", async () => {
    const { fetch, result, facts } = await ask(() => interaction(good));
    expect(result).toEqual(good);
    const [url, init] = fetch.mock.calls[0];
    const body = JSON.parse(init!.body as string);
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(init!.body).not.toContain("secret-key");
    expect(new Headers(init!.headers).get("x-goog-api-key")).toBe("secret-key");
    expect(body).toMatchObject({ model: "gemini-3.5-flash-lite", store: false, generation_config: { thinking_level: "low" } });
    expect(body.response_format.schema.required).toEqual(["headline", "text", "checks"]);
    expect(body.response_format.schema).not.toHaveProperty("$schema");
    expect(JSON.parse(body.input)).toEqual(facts);
  });

  it("asks once more after an invented figure", async () => {
    const { fetch, result } = await ask(() => interaction({ ...good, text: "CPA rose 987%." }), () => interaction(good));
    expect(result).toEqual(good);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("tries another model when Google is busy, but not with a wrong key", async () => {
    const busy = await ask(() => refusal(503, "service_unavailable"), () => interaction(good));
    expect(busy.result).toEqual(good);
    expect(JSON.parse(busy.fetch.mock.calls[1][1]!.body as string).model).toBe("gemini-helium");
    const wrongKey = await ask(() => refusal(401, "authentication"));
    expect(wrongKey.fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["figures are wrong twice", () => interaction({ ...good, checks: ["Lower it by 987%."] }), "unusable"],
    ["the answer is cut off", () => interaction('{"headline":"Cos', "incomplete"), "unusable"],
    ["the answer ends early but looks whole", () => interaction(good, "incomplete"), "unusable"],
    ["the answer is not JSON", () => interaction("Costs are up"), "unusable"],
    ["a part is missing", () => interaction({ headline: "Costs are up" }), "unusable"],
    ["the answer has another shape", () => Response.json({ candidates: [] }), "unusable"],
    ["the answer is not from the API", () => new Response("<html>"), "unusable"],
    ["the key is wrong", () => Response.json([{ error: { code: 400, message: "API key not valid" } }], { status: 400 }), "setup"],
    ["the free quota is used up", () => refusal(429, "quota_exceeded"), "quota"],
    ["there are too many requests", () => refusal(429, "rate_limit_exceeded"), "busy"],
    ["Google is overloaded", () => refusal(503, "service_unavailable"), "busy"],
    ["Google is out of reach", () => { throw new TypeError("fetch failed"); }, "busy"],
  ])("gives a reason when %s", async (_, answer, problem) => {
    const { result } = await ask(answer);
    expect(result).toBeInstanceOf(SummaryError);
    expect(result).toMatchObject({ problem, message: expect.stringContaining("Gemini") });
    expect(logged).not.toContain("secret-key");
    expect(logged).not.toContain("Cos");
  });
});

describe("saved summaries", () => {
  const text: Summary = { headline: "a", text: "b", checks: [] };
  const facts = (view: string) => ({ view }) as NonNullable<ReturnType<typeof summaryFacts>>;

  it("ask once for the same figures, also for two people at the same time", async () => {
    const ask = vi.fn(async () => text);
    const summarize = createSummaries(ask);
    await Promise.all([summarize("ann", facts("x")), summarize("bob", facts("x"))]);
    await summarize("ann", facts("x"));
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("do not keep a failure", async () => {
    const ask = vi.fn(async () => text).mockRejectedValueOnce(new SummaryError("busy"));
    const summarize = createSummaries(ask);
    await expect(summarize("ann", facts("x"))).rejects.toMatchObject({ problem: "busy" });
    await expect(summarize("ann", facts("x"))).resolves.toEqual(text);
  });

  it("limit each user per hour, but not what is already written", async () => {
    let time = 0;
    const summarize = createSummaries(async () => text, () => time);
    for (let i = 0; i < 20; i++) await summarize("ann", facts(`${i}`));
    await expect(summarize("ann", facts("new"))).rejects.toMatchObject({ problem: "limit", status: 429 });
    await expect(summarize("ann", facts("3"))).resolves.toEqual(text);
    await expect(summarize("bob", facts("new"))).resolves.toEqual(text);
    time += 61 * 60_000;
    await expect(summarize("ann", facts("later"))).resolves.toEqual(text);
  });
});
