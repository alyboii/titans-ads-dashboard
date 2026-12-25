import type { ReactNode } from "react";
import { Change } from "@/components/dashboard/change";
import { Wordmark } from "@/components/wordmark";
import type { Totals } from "@/lib/ads";
import { formatAge, formatMetric, formatPeriod } from "@/lib/format";
import { change, metric, METRICS } from "@/lib/metrics";
import { problemText } from "@/lib/problem-text";
import type { Report } from "@/lib/report";
import type { Weekly } from "@/lib/weekly";

const COLUMNS = [metric("spend"), metric("clicks"), metric("conversions"), metric("cpa")];

/** One white page to send to a client. Colours for paper are set by ".paper". */
export function WeeklyReport({ weekly, report }: { weekly: Weekly; report: Report }) {
  const { title, range, numbers, mixedCurrencies, missing, oldSince } = weekly;
  return (
    <article className="paper mx-auto max-w-[840px] bg-background text-foreground">
      <header className="paper-head flex items-end justify-between gap-6 px-10 py-7">
        <div>
          <p className="text-[13px] text-[#b4b4b4]">Weekly report</p>
          <h1 className="mt-1 text-[28px] leading-[1.15] font-black">{title}</h1>
          <p className="mt-1.5 text-[#b4b4b4]">
            {formatPeriod(range)}, compared with {formatPeriod(range.previous)}
          </p>
        </div>
        <Wordmark className="text-[26px]" />
      </header>

      <div className="px-10 pt-8 pb-9">
        {numbers ? (
          <>
            <h2 className="text-[25px] leading-[1.2] font-black tracking-[-0.01em] text-balance">{numbers.verdict.title}</h2>
            <p className="mt-1.5 text-[15px] text-muted-foreground">{numbers.verdict.text}</p>

            <Section title="The week in numbers">
              <dl className="mt-3 grid grid-cols-7 border-y">
                {METRICS.map(({ key, label, kind, better }) => (
                  <div key={key} className="py-3 pr-2">
                    <dt className="text-[13px] text-muted-foreground">{label}</dt>
                    <dd className="text-lg leading-[1.35] font-black tabular-nums">
                      {formatMetric(numbers.now[key], kind, numbers.currency)}
                    </dd>
                    <dd>
                      <Change value={change(numbers.now[key], numbers.before[key])} better={better} />
                    </dd>
                  </div>
                ))}
              </dl>
            </Section>

            <Section title="What changed">
              {numbers.findings.length === 0 && (
                <p className="mt-2 text-muted-foreground">No campaign moved enough to stand out.</p>
              )}
              <ul className="mt-2 grid gap-2.5">
                {numbers.findings.map(({ title, text, campaignId }) => (
                  <li key={`${campaignId} ${title}`}>
                    <b>{title}:</b> <span className="text-muted-foreground">{text}</span>
                  </li>
                ))}
              </ul>
            </Section>

            <Section title="Campaigns">
              <table className="mt-2 w-full text-right tabular-nums">
                <thead className="text-[13px] text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-2 text-left font-normal">Campaign</th>
                    {COLUMNS.map(({ key, label }) => (
                      <th key={key} scope="col" className="py-2 pl-4 font-normal">{label}</th>
                    ))}
                    <th scope="col" className="py-2 pl-4 font-normal">CPA change</th>
                  </tr>
                </thead>
                <tbody>
                  {numbers.campaigns.map(({ campaign, now, before }) => (
                    <Row key={campaign.id} now={now} before={before} currency={numbers.currency}>
                      <b className="block">{campaign.name}</b>
                      <span className="text-[13px] font-normal text-muted-foreground">{campaign.account.name}</span>
                    </Row>
                  ))}
                </tbody>
                <tfoot className="font-bold">
                  <Row now={numbers.now} before={numbers.before} currency={numbers.currency}>
                    Total
                  </Row>
                </tfoot>
              </table>
            </Section>
          </>
        ) : (
          <>
            <h2 className="text-[25px] leading-[1.2] font-black">No numbers for this week</h2>
            <p className="mt-1.5 text-[15px] text-muted-foreground">
              {mixedCurrencies
                ? "The accounts use different currencies, so their amounts cannot be added up. Choose one account in the dashboard, then open its report."
                : missing.length > 0
                  ? "Meta did not give any numbers for this report. The reasons are below."
                  : "No campaign spent money in these two weeks."}
            </p>
          </>
        )}

        {missing.length > 0 && (
          <Section title="Not in this report">
            <ul className="mt-2 grid gap-1">
              {missing.map(({ name, problem }) => (
                <li key={name}>
                  <b>{name}:</b> <span className="text-muted-foreground">{problem && problemText(problem)}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <footer className="mt-8 border-t pt-3 text-[13px] text-muted-foreground">
          {report.source === "sample" && <p>Sample data. The businesses and all numbers are invented.</p>}
          {oldSince !== null && <p>Some numbers could not be updated. They are from {formatAge(oldSince, report.createdAt)}.</p>}
          <p>CPA is spend divided by conversions, without campaigns that count no conversions. A week is the last seven full days.</p>
        </footer>
      </div>
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h3 className="break-after-avoid text-[17px] font-black">{title}</h3>
      {children}
    </section>
  );
}

type RowProps = { now: Totals; before: Totals; currency: string; children: ReactNode };

function Row({ now, before, currency, children }: RowProps) {
  return (
    <tr className="break-inside-avoid border-b">
      <th scope="row" className="py-2 text-left font-[inherit]">{children}</th>
      {COLUMNS.map(({ key, kind }) => (
        <td key={key} className="py-2 pl-4">{formatMetric(now[key], kind, currency)}</td>
      ))}
      <td className="py-2 pl-4">
        {now.cpa === null && before.cpa === null ? "–" : <Change value={change(now.cpa, before.cpa)} better="down" />}
      </td>
    </tr>
  );
}
