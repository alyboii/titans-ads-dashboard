export type SummaryProblem =
  | "setup" // the API key is wrong, or its account cannot pay
  | "busy" // Claude is overloaded, slow or out of reach
  | "limit" // this user asked too often
  | "unusable"; // no answer, or one that failed our checks

/** The texts are safe to show. */
const ANSWERS: Record<SummaryProblem, { status: number; message: string }> = {
  setup: {
    status: 502,
    message: "Claude did not accept the request. An admin has to check the Anthropic API key and its credit.",
  },
  busy: { status: 503, message: "Claude is not answering right now. Try again in a minute." },
  limit: { status: 429, message: "You have reached this hour's limit for new summaries." },
  unusable: {
    status: 502,
    message: "Claude's answer did not pass the check against the numbers, so it is not shown.",
  },
};

export class SummaryError extends Error {
  readonly status: number;
  constructor(readonly problem: SummaryProblem) {
    super(ANSWERS[problem].message);
    this.name = "SummaryError";
    this.status = ANSWERS[problem].status;
  }
}
