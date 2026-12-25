import { createSerializer } from "nuqs/server";
import type { Range } from "./ads";
import { filterParsers, type Filters } from "./filters";
import type { ApiError, Report } from "./report";
import type { Summary } from "./summary";

export class RequestFailed extends Error {
  constructor(readonly error: ApiError) {
    super(error.code);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new RequestFailed({ code: "offline", message: "The dashboard server did not answer. Check your connection." });
  }
  const body = await response.json().catch(() => null);
  if (response.ok && body) return body as T;
  // The session ended. Loading the page again leads to the sign-in page and clears the numbers from memory.
  if (response.status === 401) window.location.reload();
  throw new RequestFailed(body?.error ?? { code: "internal", message: "Something went wrong on the server." });
}

function reportPath(businessId: string, action: "report" | "refresh", range: Range | null): string {
  const query = range ? `?${new URLSearchParams(range)}` : "";
  return `/api/businesses/${encodeURIComponent(businessId)}/${action}${query}`;
}

/** Without a range, the server picks the last 28 full days. */
export const getReport = (businessId: string, range: Range | null, signal?: AbortSignal) =>
  call<Report>(reportPath(businessId, "report", range), { signal });

/** Asks the server to fetch new numbers from Meta now. */
export const refreshReport = (businessId: string, range: Range | null) =>
  call<Report>(reportPath(businessId, "refresh", range), { method: "POST" });

/** The filters that decide which figures a summary is about. */
export type SummaryView = Pick<Filters, "account" | "campaign" | "status" | "days" | "since" | "until">;
const serialize = createSerializer(filterParsers);

/** Has a language model describe one view. This can cost money, so it only runs after a click. */
export const writeSummary = (businessId: string, view: SummaryView, signal?: AbortSignal) =>
  call<Summary>(`/api/businesses/${encodeURIComponent(businessId)}/summary${serialize(view)}`, { method: "POST", signal });
