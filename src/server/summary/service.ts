import type { Summary } from "@/lib/summary";
import { SummaryError } from "./errors";
import type { Facts } from "./facts";
import type { WriteSummary } from "./writer";

const PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;
const MAX_SAVED = 200;

/**
 * Every new summary costs money or uses up a free quota. The same figures
 * therefore never go out twice, and each user has an hourly limit. Like the login limit, this counts
 * in the memory of one server instance.
 */
export function createSummaries(write: WriteSummary, now: () => number = Date.now) {
  const saved = new Map<string, Promise<Summary>>();
  const asked = new Map<string, number[]>();

  return async function summarize(user: string, facts: NonNullable<Facts>): Promise<Summary> {
    const key = JSON.stringify(facts);
    const existing = saved.get(key);
    if (existing) return existing;

    const recent = (asked.get(user) ?? []).filter((time) => time > now() - HOUR_MS);
    if (recent.length >= PER_HOUR) throw new SummaryError("limit");
    asked.set(user, [...recent, now()]);

    // The promise is saved, so two people who click together share one request.
    const summary = write(facts);
    saved.set(key, summary);
    if (saved.size > MAX_SAVED) saved.delete(saved.keys().next().value as string);
    summary.catch(() => saved.delete(key));
    return summary;
  };
}
