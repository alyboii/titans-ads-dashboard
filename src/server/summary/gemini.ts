import { z } from "zod";
import type { SummaryProblem } from "./errors";
import { answer, createWriter, INSTRUCTIONS, MAX_TOKENS } from "./writer";

/**
 * Both are part of Google's free tier. The small model comes first: it answers
 * in a few seconds, which is enough for a short text from finished figures. The
 * larger one steps in when the small one is busy.
 */
const MODELS = ["gemini-3.5-flash-lite", "gemini-helium"] as const;
const HOST = "https://generativelanguage.googleapis.com";
const API_REVISION = "2026-05-20"; // keeps the format of the answer stable
const TIMEOUT_MS = 25_000;
const RETRY_DELAY_MS = 1_500;
// Without the link to the JSON Schema standard, which Google does not list as supported.
const SCHEMA = { ...z.toJSONSchema(answer), $schema: undefined };

/** Only the parts of the answer that are used here. */
const interaction = z.object({
  id: z.string().optional(),
  status: z.string(),
  steps: z
    .array(z.object({ type: z.string(), content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional() }))
    .default([]),
});

class GeminiError extends Error {
  constructor(
    readonly problem: SummaryProblem,
    readonly status?: number,
    message = "",
  ) {
    super(message);
  }
}

type Options = { apiKey: string; host?: string; fetch?: typeof globalThis.fetch; retryDelay?: number };

export function createGemini({ apiKey, host = HOST, fetch = globalThis.fetch, retryDelay = RETRY_DELAY_MS }: Options) {
  async function send(model: (typeof MODELS)[number], facts: string, signal: AbortSignal): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(`${host}/v1beta/interactions`, {
        method: "POST",
        // The key goes into a header, because addresses end up in logs.
        headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json", "Api-Revision": API_REVISION },
        body: JSON.stringify({
          model,
          store: false, // Google does not have to keep the conversation, because there is no second message
          system_instruction: INSTRUCTIONS,
          input: facts,
          response_format: { type: "text", mime_type: "application/json", schema: SCHEMA },
          // A short text from finished figures needs little thinking.
          generation_config: { thinking_level: "low", max_output_tokens: MAX_TOKENS },
        }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      });
      if (response.ok) return await response.json();
    } catch (error) {
      throw new GeminiError(error instanceof SyntaxError ? "unusable" : "busy", undefined, (error as Error).name);
    }
    const { code, message } = await readError(response);
    throw new GeminiError(problemOf(response.status, code), response.status, message);
  }

  return createWriter({
    name: "Gemini",
    async ask(facts, signal) {
      const body = await send(MODELS[0], facts, signal).catch(async (error: unknown) => {
        // The free tier is often busy for a moment. A wrong key or an empty quota stays that way.
        if (!(error instanceof GeminiError) || error.problem !== "busy" || signal.aborted) throw error;
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
        return send(MODELS[1], facts, signal);
      });
      const result = interaction.safeParse(body);
      const text = result.data?.steps
        .filter(({ type }) => type === "model_output")
        .flatMap(({ content }) => content ?? [])
        .map((part) => part.text ?? "")
        .join("");
      // "incomplete" means that the text was cut off.
      const summary = result.data?.status === "completed" && text ? answer.safeParse(parseJson(text)).data : undefined;
      if (summary) return { summary, id: result.data?.id };
      console.warn("Gemini gave no usable summary", { status: result.data?.status, id: result.data?.id });
      return null;
    },
    classify: (error) =>
      error instanceof GeminiError
        ? { problem: error.problem, log: { status: error.status, reason: error.message.slice(0, 200) } }
        : null,
  });
}

function problemOf(status: number, code: string): SummaryProblem {
  if (status === 429) return code === "quota_exceeded" ? "quota" : "busy";
  if (status === 408 || status >= 500) return "busy";
  // What is left are 4xx answers: a wrong key, no access to the model, or a request Google does not accept.
  return "setup";
}

/** Google sends an error as an object or, for a wrong key, as a list with one object. */
async function readError(response: Response): Promise<{ code: string; message: string }> {
  const body: unknown = await response.json().catch(() => null);
  const { error } = ((Array.isArray(body) ? body[0] : body) ?? {}) as { error?: { code?: unknown; message?: unknown } };
  return { code: String(error?.code ?? ""), message: String(error?.message ?? "") };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
