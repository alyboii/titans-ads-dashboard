import "server-only";
import type { Writer } from "@/lib/summary";
import { env } from "../env";
import { createClaude } from "./claude";
import { createGemini } from "./gemini";
import { createSummaries } from "./service";

let current: { apiKey: string; summarize: ReturnType<typeof createSummaries> } | undefined;

/** The model whose API key is set. Null without one: the dashboard then shows only the points written by fixed rules. */
export function summaryWriter(): Writer | null {
  const { ANTHROPIC_API_KEY, GEMINI_API_KEY } = env();
  return ANTHROPIC_API_KEY ? "Claude" : GEMINI_API_KEY ? "Gemini" : null;
}

export function summaries() {
  const { ANTHROPIC_API_KEY, GEMINI_API_KEY, GEMINI_HOST } = env();
  const apiKey = ANTHROPIC_API_KEY ?? GEMINI_API_KEY;
  if (!apiKey) return null;
  if (current?.apiKey !== apiKey) {
    const write = ANTHROPIC_API_KEY ? createClaude({ apiKey }) : createGemini({ apiKey, host: GEMINI_HOST });
    current = { apiKey, summarize: createSummaries(write) };
  }
  return current.summarize;
}
