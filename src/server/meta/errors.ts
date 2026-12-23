import type { Problem, ProblemKind } from "@/lib/report";

/** Never carries the request, because its headers hold the access token. */
export class MetaError extends Error {
  constructor(readonly problem: Problem) {
    super(`Meta request failed: ${problem.kind}${problem.code ? ` (code ${problem.code})` : ""}`);
    this.name = "MetaError";
  }
}

/**
 * Use this instead of "instanceof". Pages and API routes are bundled apart, so
 * each has its own copy of the class, and an error from the shared service may
 * come from the other copy.
 */
export function isMetaError(error: unknown): error is MetaError {
  return error instanceof Error && error.name === "MetaError";
}

const TOKEN_CODES = new Set([102, 190, 2500]);
const RATE_LIMIT_CODES = new Set([4, 17, 32, 613]);

/**
 * Codes from Meta's error handling, rate limiting and Insights documentation:
 * https://developers.facebook.com/docs/graph-api/guides/error-handling
 */
export function classify(code: number | undefined, subcode: number | undefined, status: number): ProblemKind {
  if (code !== undefined) {
    if (TOKEN_CODES.has(code)) return "token";
    if (code === 10 || (code >= 200 && code <= 299)) return "permission";
    // "Object does not exist or cannot be loaded due to missing permissions"
    if (code === 100 && subcode === 33) return "permission";
    if (code === 100 && subcode === 1487534) return "too_much_data";
    if (RATE_LIMIT_CODES.has(code) || (code >= 80000 && code <= 80014)) return "rate_limit";
    if (code === 1 || code === 2) return "unavailable";
  }
  return status >= 500 ? "unavailable" : "unexpected";
}
