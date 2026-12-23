"use client";

import { useQuery } from "@tanstack/react-query";
import { writeSummary, type RequestFailed, type SummaryView } from "@/lib/api";
import type { Summary } from "@/lib/summary";

/**
 * One summary per view. Going back to a view shows its summary again, and new
 * figures from Meta ("dataFrom") make the old text disappear.
 */
export function useSummary(businessId: string, view: SummaryView, dataFrom: number | null) {
  return useQuery<Summary, RequestFailed>({
    queryKey: ["summary", businessId, view, dataFrom],
    queryFn: ({ signal }) => writeSummary(businessId, view, signal),
    enabled: false, // only on request
    staleTime: Infinity,
    refetchInterval: false,
  });
}
