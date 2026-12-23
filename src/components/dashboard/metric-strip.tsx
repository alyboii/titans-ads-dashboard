"use client";

import NumberFlow from "@number-flow/react";
import type { Totals } from "@/lib/ads";
import { EMPTY, formatMetric, numberStyle } from "@/lib/format";
import { change, METRICS, type Metric, type MetricKey } from "@/lib/metrics";
import { cn } from "@/lib/utils";
import { Change } from "./change";

type Props = {
  now: Totals;
  before: Totals | null;
  currency: string;
  selected: MetricKey;
  onSelect: (key: MetricKey) => void;
};

/** The seven totals. The chosen one is drawn in the chart below. */
export function MetricStrip({ now, before, currency, selected, onSelect }: Props) {
  return (
    <div
      role="group"
      aria-label="Choose the metric shown in the chart"
      className="grid grid-cols-2 border-y wide:grid-cols-7"
    >
      {METRICS.map(({ key, label, kind, better }) => (
        <button
          key={key}
          type="button"
          aria-pressed={selected === key}
          onClick={() => onSelect(key)}
          className={cn(
            "group relative px-[18px] pt-3.5 pb-[15px] text-left hover:bg-hover aria-pressed:bg-card",
            "before:absolute before:inset-y-0 before:left-0 before:w-[5px] before:origin-bottom before:scale-y-0 before:bg-brand-bright before:transition-transform before:duration-200 aria-pressed:before:scale-y-100",
            // Two columns on small screens, one row on large ones.
            "nth-[n+3]:max-wide:border-t even:max-wide:border-l last:max-wide:col-span-2 not-first:wide:border-l max-roomy:wide:px-3",
          )}
        >
          <span className="block text-[13px] text-muted-foreground group-aria-pressed:text-foreground">{label}</span>
          <span className="mt-[3px] mb-1 block text-2xl leading-[1.2] font-black tracking-[-0.01em] whitespace-nowrap wide:text-xl roomy:text-[clamp(20px,1.95vw,28px)]">
            <Value value={now[key]} kind={kind} currency={currency} />
          </span>
          {before && <Change value={change(now[key], before[key])} better={better} />}
        </button>
      ))}
    </div>
  );
}

function Value({ value, kind, currency }: { value: number | null; kind: Metric["kind"]; currency: string }) {
  if (value === null) return EMPTY;
  const exact = formatMetric(value, kind, currency);
  // 3,269,753 does not fit here. The table below shows it in full.
  const short = kind === "count" && value >= 100_000;
  return (
    <>
      <span className="sr-only">{exact}</span>
      <NumberFlow
        className="leading-none [--number-flow-mask-height:.1em]"
        aria-hidden="true"
        title={short ? exact : undefined}
        value={value}
        locales={short ? "en-US" : "en-GB"}
        format={
          short
            ? { notation: "compact", minimumSignificantDigits: 3, maximumSignificantDigits: 3 }
            : (numberStyle(kind, currency) as React.ComponentProps<typeof NumberFlow>["format"])
        }
        transformTiming={{ duration: 550, easing: "cubic-bezier(.2, .8, .2, 1)" }}
      />
    </>
  );
}
