import { totals, type ComparedRange } from "@/lib/ads";
import { formatMetric, formatTick } from "@/lib/format";
import { change, tone } from "@/lib/metrics";
import { ticks } from "@/lib/scale";
import type { CampaignRow } from "@/lib/selection";
import { cn } from "@/lib/utils";

const MAX_ROWS = 10;
const GRID = "grid grid-cols-[112px_minmax(0,1fr)_60px] items-center gap-2.5 wide:grid-cols-[minmax(120px,210px)_minmax(0,1fr)_66px] wide:gap-4";

type Props = { campaigns: CampaignRow[]; range: ComparedRange; compare: boolean; currency: string };

/** One line per campaign: where its CPA was, and where it is now. */
export function CpaComparison({ campaigns, range, compare, currency }: Props) {
  const withCpa = campaigns.flatMap((campaign) => {
    const { cpa: now, spend } = totals([campaign], range);
    const { cpa: before } = totals([campaign], range.previous);
    return now === null ? [] : [{ id: campaign.id, name: campaign.name, now, spend, before: compare ? before : null }];
  });
  const rows = withCpa
    .toSorted((a, b) => b.spend - a.spend)
    .slice(0, MAX_ROWS)
    .toSorted((a, b) => b.now - a.now);
  const axis = ticks(Math.max(0, ...rows.flatMap(({ now, before }) => [now, before ?? 0])));
  const top = axis[axis.length - 1];
  const at = (value: number) => `${(value / top) * 100}%`;
  const price = (value: number) => formatMetric(value, "price", currency);

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-[17px] leading-8 font-black">CPA by campaign</h2>
        {compare && rows.length > 0 && (
          <div className="flex gap-[18px] text-[13px] text-muted-foreground">
            <Key className="bg-previous">Previous</Key>
            <Key className="bg-brand-bright">Now</Key>
          </div>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="mt-3.5 text-muted-foreground">
          None of these campaigns had a conversion in this period, so there is no CPA to compare.
        </p>
      ) : (
        <>
          <ul className="mt-4">
            {rows.map(({ id, name, now, before }) => (
              <li key={id} className={`${GRID} h-[38px]`}>
                <span className="truncate" title={name}>{name}</span>
                <span className="relative h-full before:absolute before:inset-x-0 before:top-1/2 before:border-t">
                  {before !== null && (
                    <>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute top-[calc(50%-3px)] h-1.5 bg-previous/50 transition-[left,width] duration-500",
                          news(now, before) === "good" && "bg-good/50",
                          news(now, before) === "bad" && "bg-bad/50",
                        )}
                        style={{ left: at(Math.min(now, before)), width: at(Math.abs(now - before)) }}
                      />
                      <Dot className="bg-previous" left={at(before)} />
                      <span className="sr-only">{price(before)} before, now</span>
                    </>
                  )}
                  <Dot className="bg-brand-bright" left={at(now)} />
                </span>
                <span className="text-right font-bold tabular-nums" title={before === null ? undefined : `${price(before)} before`}>
                  {price(now)}
                </span>
              </li>
            ))}
          </ul>
          <div aria-hidden="true" className={`${GRID} h-[22px] text-xs text-subtle tabular-nums`}>
            <span />
            <span className="relative h-full">
              {axis.map((value, index) => (
                <span
                  key={value}
                  className={`absolute top-0.5 ${index === 0 ? "" : index === axis.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`}
                  style={{ left: at(value) }}
                >
                  {formatTick(value, "price", currency, axis)}
                </span>
              ))}
            </span>
          </div>
          {withCpa.length > MAX_ROWS && (
            <p className="mt-2 text-[13px] text-subtle">The {MAX_ROWS} campaigns with the highest spend.</p>
          )}
        </>
      )}
    </section>
  );
}

const news = (now: number, before: number) => tone(change(now, before) ?? 0, "down");

function Key({ className, children }: { className: string; children: string }) {
  return (
    <span className="flex items-center gap-[7px]">
      <span aria-hidden="true" className={`size-2.5 rounded-full ${className}`} />
      {children}
    </span>
  );
}

function Dot({ className, left }: { className: string; left: string }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute top-1/2 -mt-1.5 -ml-1.5 size-3 rounded-full shadow-[0_0_0_2px_var(--ink)] transition-[left] duration-500 ${className}`}
      style={{ left }}
    />
  );
}
