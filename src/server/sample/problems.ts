/** What the stand-in for Meta can be told to answer, to see every error screen. */
export const SAMPLE_PROBLEMS = ["token", "permission", "rate_limit", "unavailable"] as const;
export type SampleProblem = (typeof SAMPLE_PROBLEMS)[number];

/** Meta's own status codes and error objects for each of them. */
export const PROBLEM_ANSWERS: Record<SampleProblem, { status: number; error: Record<string, unknown> }> = {
  token: {
    status: 401,
    error: {
      message: "Error validating access token: Session has expired.",
      type: "OAuthException",
      code: 190,
      error_subcode: 463,
    },
  },
  permission: {
    status: 403,
    error: { message: "(#10) Application does not have permission for this action", type: "OAuthException", code: 10 },
  },
  rate_limit: {
    status: 400,
    error: { message: "(#4) Application request limit reached", type: "OAuthException", code: 4 },
  },
  unavailable: {
    status: 503,
    error: { message: "Service temporarily unavailable", type: "OAuthException", code: 2, is_transient: true },
  },
};
