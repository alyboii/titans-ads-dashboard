"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CalendarOff, CircleOff, Coins, Lock, Megaphone, WifiOff } from "lucide-react";
import { useQueryStates } from "nuqs";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { totals, type Business } from "@/lib/ads";
import { filterParsers, pickedRange, reportPath, shownRange, type Filters } from "@/lib/filters";
import { findings, verdict } from "@/lib/findings";
import { formatAge, formatPeriod } from "@/lib/format";
import { problemText, problemTitle } from "@/lib/problem-text";
import type { AccountReport, ApiError, BusinessList, Report } from "@/lib/report";
import { select } from "@/lib/selection";
import { cn } from "@/lib/utils";
import { AccountComparison } from "./account-comparison";
import { CampaignTable } from "./campaign-table";
import { ClaudeSummary } from "./claude-summary";
import { CpaComparison } from "./cpa-comparison";
import { FilterBar } from "./filter-bar";
import { Header } from "./header";
import { Message } from "./message";
import { MetricStrip } from "./metric-strip";
import { PROBLEM_ICONS } from "./problem-icon";
import { MainSkeleton, Shell } from "./shell";
import { Sidebar } from "./sidebar";
import { Trend } from "./trend";
import { useReport, type InitialReport } from "./use-report";
import { Verdict } from "./verdict";
import { WhatChanged } from "./what-changed";

type Props = {
  email: string;
  list: BusinessList;
  initial: InitialReport | null;
  /** False without an Anthropic API key. */
  claude: boolean;
};

export function Dashboard(props: Props) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // The server decides when to ask Meta again. This only keeps an open tab up to date.
            staleTime: 60_000,
            refetchInterval: 5 * 60_000,
            retry: false,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <View {...props} />
      </NuqsAdapter>
    </QueryClientProvider>
  );
}

function View({ email, list, initial, claude }: Props) {
  const [filters, setFilters] = useQueryStates(filterParsers);
  const change = (next: Partial<Filters>) => {
    // Back undoes a step to other data. Looking at the same data differently is not a step.
    const lookOnly = Object.keys(next).every((key) => key === "metric" || key === "compare");
    void setFilters(next, { history: lookOnly ? "replace" : "push" });
  };

  const business = list.businesses.find(({ id }) => id === filters.business) ?? list.businesses[0];
  const { query, refresh } = useReport(business.id, pickedRange(filters), initial);
  const report = query.data;
  const range = useMemo(
    () => report && shownRange(report, { days: filters.days, since: filters.since, until: filters.until }),
    [report, filters.days, filters.since, filters.until],
  );
  const accountId = business.accounts.some(({ id }) => id === filters.account) ? filters.account : null;

  return (
    <Shell
      email={email}
      nav={
        <Sidebar
          businesses={list.businesses}
          business={business}
          numbers={report && range && { accounts: report.accounts, range }}
          accountId={accountId}
          onBusiness={(id) => change({ business: id, account: null, campaign: null, status: null })}
          onAccount={(id) => change({ account: id, campaign: null, status: null })}
        />
      }
    >
      {report && range ? (
        <Content
          business={business}
          report={report}
          range={range}
          claude={claude}
          filters={filters}
          change={change}
          loading={query.isPlaceholderData}
          refreshing={refresh.isPending}
          refreshFailed={refresh.isError}
          onRefresh={() => !refresh.isPending && refresh.mutate()}
        />
      ) : query.error ? (
        <Failure
          error={query.error.error}
          onRetry={() => void query.refetch()}
          onReset={() => change({ since: null, until: null })}
        />
      ) : (
        <MainSkeleton />
      )}
    </Shell>
  );
}

type ContentProps = {
  business: Business;
  report: Report;
  range: Report["range"];
  claude: boolean;
  filters: Filters;
  change: (next: Partial<Filters>) => void;
  loading: boolean;
  refreshing: boolean;
  refreshFailed: boolean;
  onRefresh: () => void;
};

function Content({ business, report, range, claude, filters, change, loading, ...refresh }: ContentProps) {
  const selection = useMemo(
    () => select(report, { account: filters.account, campaign: filters.campaign, status: filters.status }),
    [report, filters.account, filters.campaign, filters.status],
  );
  const { account, all, matching, campaign, counted, currency } = selection;
  const { compare } = filters;
  const metric = filters.metric ?? (totals(counted, range).cpa === null ? "spend" : "cpa");

  const inView = account ? [account] : report.accounts;
  const saved = inView.flatMap(({ savedAt }) => savedAt ?? []);
  const { days, since, until } = filters;
  const showAll = () => change({ account: null, campaign: null, status: null });

  const body = () => {
    if (business.accounts.length === 0) {
      // Nothing to show either way, but only one of the two needs an admin.
      return business.blocked ? (
        <Message icon={Lock} title={`No permission to list the ad accounts of ${business.name}`}>
          <p>The connected Meta user belongs to this business, but may not see its ad accounts. A Business Manager admin can give access.</p>
        </Message>
      ) : (
        <Message icon={Megaphone} title={`No ad accounts in ${business.name}`}>
          <p>This business has no ad accounts yet. New ones appear after the next refresh.</p>
        </Message>
      );
    }
    if (account?.problem && !account.campaigns) {
      return (
        <Message
          icon={PROBLEM_ICONS[account.problem.kind]}
          title={account.problem.kind === "permission" ? `No permission to read ${account.account.name}` : `No data for ${account.account.name}`}
          detail={account.problem.code ? `Meta returned error ${account.problem.code}.` : undefined}
        >
          <p>
            {problemText(account.problem)}
            {report.accounts.some(({ campaigns }) => campaigns) && " The other accounts still work."}
          </p>
          <Button variant="outline" className="mt-2 text-foreground" onClick={showAll}>
            Show all accounts
          </Button>
        </Message>
      );
    }
    // Without this, "Meta refused" would look like "there are no campaigns".
    const failed = inView.filter(({ campaigns }) => !campaigns);
    if (all.length === 0 && failed.length > 0) {
      return (
        <Message icon={PROBLEM_ICONS[failed[0].problem?.kind ?? "unexpected"]} title={`No numbers for ${business.name}`}>
          <ul className="grid gap-1.5">
            {failed.map(({ account, problem }) => (
              <li key={account.id}>
                <b className="text-foreground">{account.name}:</b> {problem && problemText(problem)}
              </li>
            ))}
          </ul>
          <Button variant="outline" className="mt-2 text-foreground" onClick={refresh.onRefresh}>
            {refresh.refreshing ? "Checking…" : "Try again"}
          </Button>
        </Message>
      );
    }
    if (all.length === 0) {
      return (
        <Message icon={CalendarOff} title={`No campaigns in ${account?.account.name ?? business.name}`}>
          <p>Meta returned no campaigns here. New ones appear after the next refresh.</p>
          {account && (
            <Button variant="outline" className="mt-2 text-foreground" onClick={showAll}>
              Show all accounts
            </Button>
          )}
        </Message>
      );
    }

    return (
      <>
        <FilterBar
          filters={filters}
          selection={selection}
          timeZones={business.accounts.map(({ timeZone }) => timeZone)}
          onChange={change}
        />
        <Notices accounts={inView} now={report.createdAt} />
        {counted.length === 0 ? (
          <Message icon={CalendarOff} title="No campaigns match these filters">
            <p>There are {all.length} campaigns here with another status.</p>
            <Button variant="outline" className="mt-2 text-foreground" onClick={() => change({ status: null })}>
              Clear filters
            </Button>
          </Message>
        ) : currency === null ? (
          <Message icon={Coins} title="Choose one ad account">
            <p>
              The accounts of {business.name} use different currencies, so their amounts cannot be added up. Choose an
              account to see its numbers.
            </p>
          </Message>
        ) : (
          <>
            <Verdict {...verdict(counted, range, currency, compare)} />
            <MetricStrip
              now={totals(counted, range)}
              before={compare ? totals(counted, range.previous) : null}
              currency={currency}
              selected={metric}
              onSelect={(key) => change({ metric: key })}
            />
            <div className="grid gap-9 pt-[26px] roomy:grid-cols-[minmax(0,1fr)_340px]">
              <Trend campaigns={counted} range={range} selected={metric} compare={compare} currency={currency} />
              <WhatChanged
                findings={findings(counted, range, currency)}
                onCampaign={(id) => {
                  change({ campaign: id });
                  window.scrollTo({ top: 0 });
                }}
                summary={
                  claude ? (
                    <ClaudeSummary
                      businessId={business.id}
                      // From the selection, so an unknown id in the address does not count as another view.
                      view={{ account: account?.account.id ?? null, campaign: campaign?.id ?? null, status: filters.status, days, since, until }}
                      dataFrom={saved.length ? Math.max(...saved) : null}
                    />
                  ) : (
                    report.source === "sample" && (
                      <p className="mt-1 mb-4 text-[13px] text-subtle">Written by fixed rules, not by AI.</p>
                    )
                  )
                }
              />
            </div>
            <section className="pt-9">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="text-[17px] leading-8 font-black">Campaigns</h2>
                {campaign && (
                  <Button variant="outline" className="h-8" onClick={() => change({ campaign: null })}>
                    Show all campaigns
                  </Button>
                )}
              </div>
              <CampaignTable
                campaigns={matching}
                range={range}
                compare={compare}
                currency={currency}
                selectedId={campaign?.id ?? null}
                onSelect={(id) => change({ campaign: id })}
              />
            </section>
            <div className="grid gap-9 pt-9 roomy:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] roomy:gap-12">
              <CpaComparison campaigns={matching} range={range} compare={compare} currency={currency} />
              <AccountComparison accounts={report.accounts} range={range} selectedId={account?.account.id ?? null} />
            </div>
          </>
        )}
      </>
    );
  };

  return (
    <>
      <Header
        title={campaign?.name ?? account?.account.name ?? "All accounts"}
        subtitle={`${campaign ? `${campaign.account.name}, ` : ""}${business.name}, ${formatPeriod(range)}${compare ? `, compared with ${formatPeriod(range.previous)}` : ""}`}
        sample={report.source === "sample"}
        savedAt={saved.length ? Math.min(...saved) : null}
        serverTime={report.createdAt}
        weeklyPath={reportPath("/weekly", business.id, account?.account.id ?? null)}
        {...refresh}
      />
      <div aria-busy={loading} className={cn("transition-opacity", loading && "opacity-50")}>
        {body()}
      </div>
    </>
  );
}

/** Says so when the numbers are older than they should be, or when some are missing. */
function Notices({ accounts, now }: { accounts: AccountReport[]; now: number }) {
  const old = accounts.filter(({ problem, campaigns }) => problem && campaigns);
  // A missing permission does not go away by waiting. The lock in the menu and
  // "Not included" in the comparison say so without a banner on every visit.
  const missing = accounts.filter(({ problem, campaigns }) => !campaigns && problem?.kind !== "permission");
  const oldest = Math.min(...old.map(({ savedAt }) => savedAt ?? now));
  return (
    <>
      <Notice title={`Showing saved data from ${formatAge(oldest, now)}`} accounts={old} />
      <Notice title="Some accounts are not in these numbers" accounts={missing} />
    </>
  );
}

function Notice({ title, accounts }: { title: string; accounts: AccountReport[] }) {
  if (accounts.length === 0) return null;
  const names = new Intl.ListFormat("en").format(accounts.map(({ account }) => account.name));
  const reasons = new Set(accounts.flatMap(({ problem }) => (problem ? problemText(problem) : [])));
  const Icon = PROBLEM_ICONS[accounts[0].problem?.kind ?? "unexpected"];
  return (
    <div role="status" className="mb-[18px] flex items-start gap-3 rounded-sm bg-card px-4 py-[13px]">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-bad" />
      <div>
        <p className="font-bold">{title}</p>
        <p className="text-muted-foreground">
          {names}: {[...reasons].join(" ")}
        </p>
      </div>
    </div>
  );
}

/** The browser asked for a report and got none at all. */
function Failure({ error, onRetry, onReset }: { error: ApiError; onRetry: () => void; onReset: () => void }) {
  if (error.code === "bad_request") {
    return (
      <Message page icon={CalendarOff} title="This period cannot be shown">
        <p>{error.message}</p>
        <Button variant="outline" className="mt-2 text-foreground" onClick={onReset}>
          Show the last 28 days
        </Button>
      </Message>
    );
  }
  const [icon, title, text] =
    error.code === "meta"
      ? [PROBLEM_ICONS[error.problem.kind], problemTitle(error.problem.kind), problemText(error.problem)]
      : error.code === "offline"
        ? [WifiOff, "No connection to the dashboard", error.message]
        : [CircleOff, "The numbers could not be loaded", error.message];
  return (
    <Message page icon={icon} title={title}>
      <p>{text}</p>
      <Button variant="outline" className="mt-2 text-foreground" onClick={onRetry}>
        Try again
      </Button>
    </Message>
  );
}
