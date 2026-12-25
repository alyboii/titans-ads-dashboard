import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { PrintButton } from "@/components/weekly/print-button";
import { WeeklyReport } from "@/components/weekly/weekly-report";
import { loadFilters, reportPath } from "@/lib/filters";
import { weekly } from "@/lib/weekly";
import { ads } from "@/server/ads";
import { isMetaError } from "@/server/meta/errors";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Weekly report" };

export default function WeeklyPage({ searchParams }: PageProps<"/weekly">) {
  return (
    <main className="px-6 py-8 pl-[calc(var(--slab)+24px)] print:p-0">
      <Suspense fallback={<p className="text-center text-muted-foreground">Preparing the report…</p>}>
        <Loaded searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Loaded({ searchParams }: Pick<PageProps<"/weekly">, "searchParams">) {
  await requireUser();
  const filters = await loadFilters(searchParams);

  const list = await ads()
    .getBusinesses()
    .catch((error: unknown) => {
      if (isMetaError(error)) return null;
      throw error;
    });
  const business = list?.businesses.find(({ id }) => id === filters.business) ?? list?.businesses.at(0);
  // The dashboard already explains why there is nothing to show.
  if (!business) redirect("/");

  const report = await ads().getReport(business.id, {});
  const account = business.accounts.some(({ id }) => id === filters.account) ? filters.account : null;
  return (
    <>
      <div className="mx-auto mb-5 flex max-w-[840px] items-center justify-between gap-4 print:hidden">
        <Link href={reportPath("/", business.id, account)} className={buttonVariants({ variant: "outline" })}>
          <ArrowLeft aria-hidden="true" />
          Back to the dashboard
        </Link>
        <PrintButton />
      </div>
      <WeeklyReport weekly={weekly(report, account)} report={report} />
    </>
  );
}
