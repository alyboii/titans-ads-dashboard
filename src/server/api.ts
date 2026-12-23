import "server-only";
import type { ApiError, ProblemKind } from "@/lib/report";
import { isBadRequest } from "./ads/service";
import { isMetaError } from "./meta/errors";
import { currentUser } from "./session";
import { SummaryError } from "./summary/errors";

const HEADERS = { "Cache-Control": "private, no-store" };

const STATUS: Record<ProblemKind, number> = {
  token: 502,
  permission: 502,
  rate_limit: 503,
  too_much_data: 400,
  unavailable: 503,
  unexpected: 502,
};

function failure(status: number, error: ApiError) {
  return Response.json({ error }, { status, headers: HEADERS });
}

/**
 * Wraps every endpoint: checks the session next to the data, not only in the
 * proxy, and turns errors into answers that never contain internal details.
 */
export function endpoint<Context>(handler: (request: Request, context: Context, user: string) => Promise<unknown>) {
  return async (request: Request, context: Context): Promise<Response> => {
    const user = await currentUser();
    if (!user) {
      return failure(401, { code: "signed_out", message: "Sign in to use this endpoint." });
    }
    try {
      return Response.json(await handler(request, context, user), { headers: HEADERS });
    } catch (error) {
      if (isBadRequest(error)) {
        return failure(error.status, { code: "bad_request", message: error.message });
      }
      if (isMetaError(error)) {
        return failure(STATUS[error.problem.kind], { code: "meta", problem: error.problem });
      }
      if (error instanceof SummaryError) {
        return failure(error.status, { code: "summary", message: error.message });
      }
      console.error(error);
      return failure(500, { code: "internal", message: "Something went wrong on the server." });
    }
  };
}
