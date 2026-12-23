import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { connectionText, problemText, problemTitle } from "@/lib/problem-text";
import type { ProblemKind } from "@/lib/report";
import { createAdsService } from "@/server/ads/service";
import { SAMPLE_PROBLEMS } from "@/server/sample/problems";

beforeAll(() => void vi.spyOn(console, "warn").mockImplementation(() => undefined));
afterAll(() => void vi.restoreAllMocks());

// The stand-in sends Meta's own codes, so this also checks how the app reads them.
it.each(SAMPLE_PROBLEMS)("a %s answer from Meta is recognized", async (kind) => {
  const service = createAdsService({ sampleProblem: kind });
  await expect(service.getBusinesses()).rejects.toMatchObject({ problem: { kind } });
}, 10_000);

it("a real token never uses the sample problem", async () => {
  const fetch = vi.fn(async () => Response.json({ data: [] }));
  const service = createAdsService({ token: "real", sampleProblem: "token", fetch });
  await expect(service.getBusinesses()).resolves.toMatchObject({ source: "live", businesses: [] });
});

it("every kind has its own title and text", () => {
  const kinds: ProblemKind[] = ["token", "permission", "rate_limit", "too_much_data", "unavailable", "unexpected"];
  for (const text of [problemTitle, (kind: ProblemKind) => problemText({ kind }), (kind: ProblemKind) => connectionText({ kind })]) {
    expect(new Set(kinds.map(text)).size).toBe(kinds.length);
  }
});
