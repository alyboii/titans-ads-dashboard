import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { SummaryProblem } from "./errors";
import { answer, createWriter, INSTRUCTIONS, MAX_TOKENS } from "./writer";

const MODEL = "claude-opus-5-6";
const TIMEOUT_MS = 25_000;

export function createClaude({ apiKey, fetch }: { apiKey: string; fetch?: typeof globalThis.fetch }) {
  // The SDK repeats a failed request once.
  const client = new Anthropic({ apiKey, fetch, timeout: TIMEOUT_MS, maxRetries: 1 });

  return createWriter({
    name: "Claude",
    async ask(facts, signal) {
      const response = await client.beta.messages.parse(
        {
          model: MODEL,
          max_tokens: MAX_TOKENS,
          // A short text from finished figures needs little thinking.
          output_config: { effort: "low", format: betaZodOutputFormat(answer) },
          // If a safety filter stops the request by mistake, Anthropic asks another Claude model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: INSTRUCTIONS,
          messages: [{ role: "user", content: facts }],
        },
        { signal },
      );
      const summary = response.stop_reason === "end_turn" ? response.parsed_output : null;
      if (summary) return { summary, id: response.id };
      console.warn("Claude gave no usable summary", { stopReason: response.stop_reason, id: response.id });
      return null;
    },
    classify(error) {
      const problem = problemOf(error);
      // The message of other errors can repeat parts of the answer, so only the name is logged.
      return (
        problem && {
          problem,
          log:
            error instanceof Anthropic.APIError
              ? { reason: error.message.slice(0, 200), status: error.status, id: error.requestID }
              : { reason: (error as Error).name },
        }
      );
    },
  });
}

function problemOf(error: unknown): SummaryProblem | null {
  if (
    error instanceof Anthropic.RateLimitError ||
    error instanceof Anthropic.APIConnectionError ||
    error instanceof Anthropic.APIUserAbortError ||
    error instanceof Anthropic.InternalServerError
  ) {
    return "busy";
  }
  // What is left are 4xx answers: a wrong key, no credit, or no access to the model.
  if (error instanceof Anthropic.APIError) return "setup";
  // parse() throws this for an answer that is not the JSON we asked for.
  if (error instanceof Anthropic.AnthropicError) return "unusable";
  return null;
}
