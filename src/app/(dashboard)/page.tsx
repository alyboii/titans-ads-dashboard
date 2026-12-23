import { Building2 } from "lucide-react";
import { createLoader } from "nuqs/server";
import { Suspense } from "react";
import { Dashboard } from "@/components/dashboard/dashboard";
import { Message } from "@/components/dashboard/message";
import { PROBLEM_ICONS } from "@/components/dashboard/problem-icon";
import { RetryButton } from "@/components/dashboard/retry-button";
import { MainSkeleton, Shell } from "@/components/dashboard/shell";
import { filterParsers, pickedRange } from "@/lib/filters";
import { connectionText, problemTitle } from "@/lib/problem-text";
import type { BusinessList, Problem } from "@/lib/report";
import { ads } from "@/server/ads";
import { isBadRequest } from "@/server/ads/service";
import { env } from "@/server/env";
import { isMetaError } from "@/server/meta/errors";
import { requireUser } from "@/server/session";

const loadFilters = createLoader(filterParsers);

export default function DashboardPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense
      fallback={
        <Shell>
          <MainSkeleton />
        </Shell>
      }
    >
      <Loaded searchParams={searchParams} />
    </Suspense>
  );
}

/** Sends the first view with its numbers. After that, the browser asks the API. */
async function Loaded({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const email = await requireUser();
  const filters = await loadFilters(searchParams);

  const list = await loadBusinesses();
  if ("kind" in list) {
    return (
      <Shell email={email}>
        <Message page
          icon={PROBLEM_ICONS[list.kind]}
          title={problemTitle(list.kind)}
          detail={list.traceId && `For Meta support: error ${list.code}, trace ${list.traceId}`}
        >
          <p>{connectionText(list)}</p>
          <RetryButton />
        </Message>
      </Shell>
    );
  }
  const business = list.businesses.find(({ id }) => id === filters.business) ?? list.businesses.at(0);
  if (!business) {
    return (
      <Shell email={email}>
        <Message page icon={Building2} title="No Business Manager yet">
          <p>The connected Meta user is not part of one. Add the user to a Business Manager to see its accounts here.</p>
          <RetryButton />
        </Message>
      </Shell>
    );
  }

  const range = pickedRange(filters);
  const report = await ads()
    .getReport(business.id, range ?? {})
    .catch((error: unknown) => {
      // The browser asks again, gets the same answer, and explains it.
      if (isBadRequest(error)) return null;
      throw error;
    });
  return <Dashboard email={email} list={list} initial={report && { report, range }} claude={Boolean(env().ANTHROPIC_API_KEY)} />;
}

async function loadBusinesses(): Promise<BusinessList | Problem> {
  try {
    return await ads().getBusinesses();
  } catch (error) {
    if (isMetaError(error)) return error.problem;
    throw error;
  }
}
