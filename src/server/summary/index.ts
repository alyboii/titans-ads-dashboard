import "server-only";
import { env } from "../env";
import { createClaude } from "./claude";
import { createSummaries } from "./service";

let current: { apiKey: string; summarize: ReturnType<typeof createSummaries> } | undefined;

/** Null without an API key. The dashboard then shows only the points written by fixed rules. */
export function summaries() {
  const apiKey = env().ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  if (current?.apiKey !== apiKey) {
    current = { apiKey, summarize: createSummaries(createClaude({ apiKey })) };
  }
  return current.summarize;
}
