import { ads } from "@/server/ads";
import { endpoint } from "@/server/api";

/** Asks Meta for new numbers before the 15 minutes are over. Still only reads. */
export const POST = endpoint(
  async (request, { params }: RouteContext<"/api/businesses/[businessId]/refresh">) => {
    const { businessId } = await params;
    const search = new URL(request.url).searchParams;
    return ads().getReport(
      businessId,
      { since: search.get("since") ?? undefined, until: search.get("until") ?? undefined },
      { refresh: true },
    );
  },
);
