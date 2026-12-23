import type { Problem, ProblemKind } from "./report";

/** The kinds of failure that concern the whole connection, not one ad account. */
export function problemTitle(kind: ProblemKind): string {
  switch (kind) {
    case "token":
      return "The connection to Meta has ended";
    case "permission":
      return "No permission to list the businesses";
    case "rate_limit":
      return "Meta's request limit is reached";
    case "too_much_data":
      return "Too much data for one request";
    case "unavailable":
      return "Meta is not answering";
    case "unexpected":
      return "Meta sent an unknown answer";
  }
}

/** What happened to an ad account and what to do about it. */
export function problemText({ kind, retryAfterMinutes }: Problem): string {
  switch (kind) {
    case "token":
      return "Meta no longer accepts the access token. An admin has to add a new one on the server.";
    case "permission":
      return "No access. A Business Manager admin can share this ad account.";
    case "rate_limit":
      return retryAfterMinutes
        ? `Meta's request limit is reached. New numbers in about ${retryAfterMinutes} min.`
        : "Meta's request limit is reached. Try again in a few minutes.";
    case "too_much_data":
      return "Too much data for one request. Choose a shorter period.";
    case "unavailable":
      return "Meta did not answer. Try again in a minute.";
    case "unexpected":
      return "Meta sent an answer this dashboard cannot read.";
  }
}

/** The same for the first request, which lists the businesses. Without it there is nothing to show. */
export function connectionText(problem: Problem): string {
  switch (problem.kind) {
    case "permission":
      return "The access token works, but it may not list Business Managers. An admin has to give it the business_management permission.";
    case "rate_limit":
      return problem.retryAfterMinutes
        ? `Too many requests were sent. Meta answers again in about ${problem.retryAfterMinutes} min.`
        : "Too many requests were sent. Try again in a few minutes.";
    case "unavailable":
      return "Meta could not be reached, or it reported a temporary error. This is usually over after a few minutes.";
    default:
      return problemText(problem);
  }
}
