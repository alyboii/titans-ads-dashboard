import { ads } from "@/server/ads";
import { endpoint } from "@/server/api";

/** ?since=2026-12-01&until=2026-12-14, or no dates for the last 28 full days. */
export const GET = endpoint(
  async (request, { params }: RouteContext<"/api/businesses/[businessId]/report">) => {
    const { businessId } = await params;
    const search = new URL(request.url).searchParams;
    return ads().getReport(businessId, {
      since: search.get("since") ?? undefined,
      until: search.get("until") ?? undefined,
    });
  },
);
