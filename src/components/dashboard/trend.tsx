"use client";

import { ChartLine, Table } from "lucide-react";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { dailyTotals, type ComparedRange } from "@/lib/ads";
import { formatDay, formatMetric, formatTick } from "@/lib/format";
import { change, metric, type MetricKey } from "@/lib/metrics";
import { isAlone, ticks } from "@/lib/scale";
import type { CampaignRow } from "@/lib/selection";
import { Change } from "./change";
import { ChartGap } from "./chart-gap";

type Point = { date: string; now: number | null; dateBefore: string; before: number | null };

type Props = {
  campaigns: CampaignRow[];
  range: ComparedRange;
  selected: MetricKey;
  compare: boolean;
  currency: string;
};

export function Trend({ campaigns, range, selected, compare, currency }: Props) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const { label, better } = metric(selected);
  const before = dailyTotals(campaigns, range.previous);
  const points: Point[] = dailyTotals(campaigns, range).map((day, index) => ({
    date: day.date,
    now: day[selected],
    dateBefore: before[index].date,
    before: before[index][selected],
  }));

  return (
    <section aria-label={`${label} per day`} className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-[17px] leading-8 font-black">{label} per day</h2>
        <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1 text-[13px] text-muted-foreground">
          {compare && view === "chart" && (
            <>
              <Key className="h-0.5 bg-brand-bright">This period</Key>
              <Key className="border-t-2 border-dashed border-previous">Previous period</Key>
              {better && (
                <>
                  <Key className="h-2.5 bg-good/35">Better</Key>
                  <Key className="h-2.5 bg-bad/35">Worse</Key>
                </>
              )}
            </>
          )}
          <Button
            variant="outline"
            className="h-8 text-foreground"
            onClick={() => setView(view === "chart" ? "table" : "chart")}
          >
            {view === "chart" ? <Table aria-hidden="true" /> : <ChartLine aria-hidden="true" />}
            {view === "chart" ? "Table" : "Chart"}
          </Button>
        </div>
      </div>
      {/* Next to "What changed" it grows with that text. Placed absolutely, the chart cannot push back. */}
      <div className="relative mt-3.5 h-[296px] roomy:h-auto roomy:max-h-[560px] roomy:min-h-[372px] roomy:flex-1">
        <div className="absolute inset-0">
          {view === "chart" ? (
            <Chart points={points} selected={selected} compare={compare} currency={currency} />
          ) : (
            <DailyTable points={points} selected={selected} compare={compare} currency={currency} />
          )}
        </div>
      </div>
    </section>
  );
}

function Key({ className, children }: { className: string; children: string }) {
  return (
    <span className="flex items-center gap-[7px]">
      <span aria-hidden="true" className={`w-4 ${className}`} />
      {children}
    </span>
  );
}

type ViewProps = Omit<Props, "campaigns" | "range"> & { points: Point[] };

function Chart({ points, selected, compare, currency }: ViewProps) {
  const { label, kind, better } = metric(selected);
  const values = points.flatMap(({ now, before }) => (compare ? [now, before] : [now])).filter((value) => value !== null);
  const axis = ticks(Math.max(0, ...values), Math.min(...values));
  const last = points.length - 1;
  const nowValues = points.map(({ now }) => now);
  const beforeValues = points.map(({ before }) => before);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart
        data={points}
        // The note about the widest gap goes above the lines, where nothing can cross it.
        margin={{ top: 34, right: 14, bottom: 0, left: 0 }}
        title={`${label} per day. Use the arrow keys to read each day.`}
      >
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <YAxis
          width={56}
          domain={[axis[0], axis[axis.length - 1]]}
          ticks={axis}
          tickFormatter={(value: number) => formatTick(value, kind, currency, axis)}
          tick={{ fill: "var(--text-3)", fontSize: 12 }}
          tickMargin={8}
          axisLine={false}
          tickLine={false}
        />
        <XAxis
          dataKey="date"
          tickFormatter={formatDay}
          tick={{ fill: "var(--text-3)", fontSize: 12 }}
          tickMargin={10}
          interval="preserveEnd"
          minTickGap={52}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          content={({ active, payload }) => {
            const point = payload?.[0]?.payload as Point | undefined;
            if (!active || !point) return null;
            return (
              <dl className="grid min-w-[168px] grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 rounded-sm border border-input bg-black px-3 py-2 text-[13px] text-muted-foreground">
                <TipRow day={point.date} value={formatMetric(point.now, kind, currency)} />
                {compare && <TipRow day={point.dateBefore} value={formatMetric(point.before, kind, currency)} />}
              </dl>
            );
          }}
          cursor={{ stroke: "var(--text-3)" }}
          animationDuration={120}
        />
        {compare && (
          <ChartGap
            dates={points.map(({ date }) => date)}
            now={nowValues}
            before={beforeValues}
            better={better}
            describe={(index) =>
              `${formatDay(points[index].date)}: ${formatMetric(nowValues[index], kind, currency)}, was ${formatMetric(beforeValues[index], kind, currency)} on ${formatDay(points[index].dateBefore)}`
            }
          />
        )}
        {compare && (
          <Line
            dataKey="before"
            stroke="var(--previous)"
            strokeWidth={1.5}
            strokeDasharray="5 4"
            dot={({ key, index, cx, cy }) =>
              isAlone(beforeValues, index) ? <circle key={key} cx={cx} cy={cy} r={2.5} fill="var(--previous)" /> : <g key={key} />
            }
            activeDot={{ r: 4, fill: "var(--previous)", stroke: "var(--ink)", strokeWidth: 2 }}
            animationDuration={650}
          />
        )}
        <Line
          dataKey="now"
          stroke="var(--brand-bright)"
          strokeWidth={2}
          // Marks the latest day. The other days get a dot while pointed at.
          dot={({ key, index, cx, cy }) =>
            index === last && nowValues[index] !== null ? (
              <circle key={key} cx={cx} cy={cy} r={4.5} fill="var(--brand-bright)" stroke="var(--ink)" strokeWidth={2} />
            ) : isAlone(nowValues, index) ? (
              <circle key={key} cx={cx} cy={cy} r={3} fill="var(--brand-bright)" />
            ) : (
              <g key={key} />
            )
          }
          activeDot={{ r: 5, fill: "var(--brand-bright)", stroke: "var(--ink)", strokeWidth: 2 }}
          animationDuration={650}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

function TipRow({ day, value }: { day: string; value: string }) {
  return (
    <>
      <dt>{formatDay(day)}</dt>
      <dd className="text-right font-bold text-foreground tabular-nums">{value}</dd>
    </>
  );
}

/** The same numbers as text, newest day first. */
function DailyTable({ points, selected, compare, currency }: ViewProps) {
  const { label, kind, better } = metric(selected);
  return (
    <div className="relative h-full overflow-auto" tabIndex={0} role="region" aria-label="Daily values">
      <table className="w-full border-collapse text-right whitespace-nowrap tabular-nums [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
        <thead className="sticky top-0 bg-background text-[13px] text-muted-foreground">
          <tr className="border-b">
            <th scope="col" className="text-left">Day</th>
            <th scope="col">{label}</th>
            {compare && <th scope="col">Previous period</th>}
            {compare && <th scope="col">Change</th>}
          </tr>
        </thead>
        <tbody>
          {points.toReversed().map(({ date, now, before }) => (
            <tr key={date} className="border-b">
              <th scope="row" className="text-left font-normal">{formatDay(date)}</th>
              <td>{formatMetric(now, kind, currency)}</td>
              {compare && <td>{formatMetric(before, kind, currency)}</td>}
              {compare && (
                <td>
                  <Change value={change(now, before)} better={better} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
