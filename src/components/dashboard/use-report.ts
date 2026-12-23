"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { Range } from "@/lib/ads";
import { getReport, refreshReport, type RequestFailed } from "@/lib/api";
import type { Report } from "@/lib/report";

const reportKey = (businessId: string, range: Range | null) =>
  ["report", businessId, range?.since ?? "latest", range?.until ?? "latest"] as const;

/** What the server already rendered, and the filters it was rendered for. */
export type InitialReport = { report: Report; range: Range | null };

export function useReport(businessId: string, range: Range | null, initial: InitialReport | null) {
  const client = useQueryClient();
  const router = useRouter();
  const key = reportKey(businessId, range);
  const isInitial =
    initial !== null && reportKey(initial.report.business.id, initial.range).join() === key.join();

  const query = useQuery<Report, RequestFailed>({
    queryKey: key,
    queryFn: ({ signal }) => getReport(businessId, range, signal),
    ...(isInitial && { initialData: initial.report, initialDataUpdatedAt: initial.report.createdAt }),
    // While a new period loads, the old numbers stay, dimmed. Another business
    // starts empty, because its name above someone else's numbers would be wrong.
    placeholderData: (previous) => (previous?.business.id === businessId ? previous : undefined),
  });

  const refresh = useMutation<Report, RequestFailed>({
    mutationKey: key,
    mutationFn: () => refreshReport(businessId, range),
    onSuccess: (report) => {
      client.setQueryData(key, report);
      // The menu comes with the page. This brings in ad accounts that are new since then.
      router.refresh();
    },
  });

  return { query, refresh };
}
