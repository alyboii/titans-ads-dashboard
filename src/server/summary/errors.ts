import type { Writer } from "@/lib/summary";

export type SummaryProblem =
  | "setup" // the API key is wrong, or its account cannot pay
  | "busy" // the model is overloaded, slow or out of reach
  | "quota" // the account behind the API key has used up its requests
  | "limit" // this user asked too often
  | "unusable"; // no answer, or one that failed our checks

const STATUS: Record<SummaryProblem, number> = { setup: 502, busy: 503, quota: 503, limit: 429, unusable: 502 };

/** The texts are safe to show. */
function message(problem: SummaryProblem, writer: string): string {
  switch (problem) {
    case "setup":
      return `${writer} did not accept the request. An admin has to check its API key and credit on the server.`;
    case "busy":
      return `${writer} is not answering right now. Try again in a minute.`;
    case "quota":
      return `The request limit of the connected ${writer} account is reached. Try again later.`;
    case "limit":
      return "You have reached this hour's limit for new summaries.";
    case "unusable":
      return `The answer from ${writer} did not pass the check against the numbers, so it is not shown.`;
  }
}

export class SummaryError extends Error {
  readonly status: number;
  constructor(
    readonly problem: SummaryProblem,
    writer?: Writer,
  ) {
    super(message(problem, writer ?? "The AI model"));
    this.name = "SummaryError";
    this.status = STATUS[problem];
  }
}
