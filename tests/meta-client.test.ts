import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createMetaClient, GRAPH_URL } from "@/server/meta/client";
import { classify, isMetaError, MetaError } from "@/server/meta/errors";

const TOKEN = "secret-token";
const item = z.object({ id: z.string() });

/** Answers each request with the next response and keeps what was sent. */
function setup(responses: (() => Response | Promise<Response>)[], appSecret?: string) {
  const sent: { url: URL; init: RequestInit }[] = [];
  const wait = vi.fn(async () => undefined);
  const client = createMetaClient({
    token: TOKEN,
    appSecret,
    wait,
    fetch: async (url, init = {}) => {
      sent.push({ url: new URL(String(url)), init });
      return responses[Math.min(sent.length, responses.length) - 1]();
    },
  });
  const problem = () =>
    client.getAll("me/businesses", {}, item).then(
      () => expect.unreachable("the request should have failed"),
      (error: unknown) => {
        expect(error).toBeInstanceOf(MetaError);
        expect(JSON.stringify(error) + String(error)).not.toContain(TOKEN);
        return (error as MetaError).problem;
      },
    );
  return { client, sent, wait, problem };
}

const ok = (body: unknown) => () => Response.json(body);
const fail = (status: number, error: object, headers?: HeadersInit) => () =>
  Response.json({ error }, { status, headers });

describe("requests to Meta", () => {
  it("only read, and carry the token in a header instead of the address", async () => {
    const { client, sent } = setup([ok({ data: [] })]);
    await client.getAll("me/businesses", { fields: "id" }, item);
    expect(sent[0].url.href).toBe(`${GRAPH_URL}/me/businesses?fields=id`);
    expect(sent[0].init).toMatchObject({
      method: "GET",
      redirect: "error",
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
  });

  it("are signed when an app secret is set", async () => {
    const { client, sent } = setup([ok({ data: [] })], "app-secret");
    await client.getAll("me/businesses", {}, item);
    const proof = createHmac("sha256", "app-secret").update(TOKEN).digest("hex");
    expect(sent[0].url.searchParams.get("appsecret_proof")).toBe(proof);
    expect(sent[0].url.href).not.toContain("app-secret");
  });
});

describe("lists", () => {
  it("follow the cursor until Meta sends no next link, also past an empty page", async () => {
    const page = (ids: string[], after?: string) =>
      ok({ data: ids.map((id) => ({ id })), paging: { cursors: { after }, ...(after && { next: "https://elsewhere.example/" }) } });
    const { client, sent } = setup([page(["1", "2"], "A"), page([], "B"), page(["3"])]);
    expect(await client.getAll("me/businesses", {}, item)).toEqual([{ id: "1" }, { id: "2" }, { id: "3" }]);
    expect(sent.map(({ url }) => url.searchParams.get("after"))).toEqual([null, "A", "B"]);
    expect(new Set(sent.map(({ url }) => url.host))).toEqual(new Set(["graph.facebook.com"]));
  });

  it("stop at a limit instead of running forever", async () => {
    const endless = ok({ data: [], paging: { cursors: { after: "A" }, next: "x" } });
    expect(await setup([endless]).problem()).toEqual({ kind: "too_much_data" });
  });

  it("reject data in a shape we do not know", async () => {
    expect(await setup([ok({ data: [{ id: 5 }] })]).problem()).toEqual({ kind: "unexpected" });
    expect(await setup([ok({})]).problem()).toEqual({ kind: "unexpected" });
  });
});

describe("errors", () => {
  it("are recognised by Meta's code", () => {
    const cases: [number, number | undefined, string][] = [
      [190, 463, "token"],
      [2500, undefined, "token"],
      [10, undefined, "permission"],
      [200, undefined, "permission"],
      [294, undefined, "permission"],
      [100, 33, "permission"],
      [100, 1487534, "too_much_data"],
      [4, 1504022, "rate_limit"],
      [17, undefined, "rate_limit"],
      [613, undefined, "rate_limit"],
      [80000, 2446079, "rate_limit"],
      [80004, 2446079, "rate_limit"],
      [2, undefined, "unavailable"],
      [100, undefined, "unexpected"],
    ];
    for (const [code, subcode, kind] of cases) expect([code, classify(code, subcode, 400)]).toEqual([code, kind]);
    expect(classify(undefined, undefined, 502)).toBe("unavailable");
  });

  it("are recognised when another bundle has its own copy of the class", async () => {
    vi.resetModules();
    const other = await import("@/server/meta/errors");
    const error = new other.MetaError({ kind: "token" });
    expect(error).not.toBeInstanceOf(MetaError);
    expect(isMetaError(error)).toBe(true);
    expect(isMetaError(new Error("bug"))).toBe(false);
  });

  it("keep Meta's trace id, and are not repeated when repeating cannot help", async () => {
    const expired = setup([fail(400, { code: 190, message: `Bad token ${TOKEN}`, fbtrace_id: "T1" })]);
    expect(await expired.problem()).toEqual({ kind: "token", code: 190, traceId: "T1" });
    expect(expired.sent).toHaveLength(1);
  });

  it("say how long a rate limit lasts, and never retry into it", async () => {
    const usage = { "1": [{ type: "ads_insights", estimated_time_to_regain_access: 19 }] };
    const limited = setup([
      fail(400, { code: 80000 }, { "x-business-use-case-usage": JSON.stringify(usage) }),
    ]);
    expect(await limited.problem()).toMatchObject({ kind: "rate_limit", retryAfterMinutes: 19 });
    expect(limited.sent).toHaveLength(1);
  });

  it("survive a broken usage header", async () => {
    const limited = setup([fail(400, { code: 4 }, { "x-business-use-case-usage": "{oops" })]);
    expect(await limited.problem()).toMatchObject({ kind: "rate_limit", retryAfterMinutes: undefined });
  });

  it("from a short outage are tried again, then reported", async () => {
    const lost = () => Promise.reject(new TypeError("fetch failed"));
    const recovers = setup([lost, fail(500, { code: 2 }), ok({ data: [{ id: "1" }] })]);
    expect(await recovers.client.getAll("me/businesses", {}, item)).toEqual([{ id: "1" }]);
    expect(recovers.wait).toHaveBeenCalledTimes(2);

    expect((await setup([lost]).problem()).reason).toBe("TypeError");

    const down = setup([() => new Response("<html>", { status: 503 })]);
    expect(await down.problem()).toMatchObject({ kind: "unavailable" });
    expect(down.sent).toHaveLength(3);
  });

  it("from a long timeout are reported at once, so nobody waits for a second one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const timeout = setup([
        () => {
          vi.advanceTimersByTime(10_000);
          const cause = Object.assign(new Error(), { code: "UND_ERR_CONNECT_TIMEOUT" });
          return Promise.reject(new TypeError("fetch failed", { cause }));
        },
      ]);
      expect(await timeout.problem()).toEqual({ kind: "unavailable", reason: "UND_ERR_CONNECT_TIMEOUT" });
      expect(timeout.sent).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
