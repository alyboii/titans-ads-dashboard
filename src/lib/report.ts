import type { AdAccount, Business, Campaign, ComparedRange } from "./ads";

/** What the server sends to the dashboard. */
export type Source = "live" | "sample";

export type ProblemKind =
  | "token" // missing, expired or revoked: an admin has to replace it
  | "permission" // the token works, but not for this object
  | "rate_limit" // too many requests: wait
  | "too_much_data" // ask for a shorter period
  | "unavailable" // Meta is down or slow: try again later
  | "unexpected"; // an answer we do not understand

/** Why Meta did not give us data, in terms the dashboard can act on. */
export type Problem = {
  kind: ProblemKind;
  /** Meta's own error code and trace id, for support requests. */
  code?: number;
  traceId?: string;
  /** Why the connection failed, for example "ECONNRESET". */
  reason?: string;
  retryAfterMinutes?: number;
};

export type AccountReport = {
  account: AdAccount;
  /** Null if there is nothing to show. "problem" then says why. */
  campaigns: Campaign[] | null;
  savedAt: number | null;
  problem: Problem | null;
};

export type BusinessList = { source: Source; businesses: Business[]; problem: Problem | null };

export type Report = {
  source: Source;
  business: { id: string; name: string };
  range: ComparedRange;
  createdAt: number;
  accounts: AccountReport[];
};

export type ApiError =
  | { code: "meta"; problem: Problem }
  | { code: "signed_out" | "bad_request" | "internal" | "offline" | "summary"; message: string };
