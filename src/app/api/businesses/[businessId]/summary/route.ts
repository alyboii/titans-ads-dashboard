import { createLoader } from "nuqs/server";
import { filterParsers, pickedRange } from "@/lib/filters";
import { ads } from "@/server/ads";
import { BadRequest } from "@/server/ads/service";
import { endpoint } from "@/server/api";
import { summaries } from "@/server/summary";
import { summaryFacts } from "@/server/summary/facts";

export const maxDuration = 60;

const loadFilters = createLoader(filterParsers);

/**
 * Takes the same filters as the page and nothing else. The server looks up the
 * figures itself, so nobody can use this endpoint to send Claude other text.
 */
export const POST = endpoint(
  async (request, { params }: RouteContext<"/api/businesses/[businessId]/summary">, user) => {
    const summarize = summaries();
    if (!summarize) throw new BadRequest("Claude is not set up on this server.", 404);

    const { businessId } = await params;
    const filters = loadFilters(new URL(request.url).searchParams);
    const report = await ads().getReport(businessId, pickedRange(filters) ?? {});
    const facts = summaryFacts(report, filters);
    if (!facts) throw new BadRequest("This view has no numbers to summarize.");
    return summarize(user, facts);
  },
);
