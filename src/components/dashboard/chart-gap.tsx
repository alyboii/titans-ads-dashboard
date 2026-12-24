import { usePlotArea, useXAxisScale, useYAxisScale, type PlotArea } from "recharts";
import { gaps, widestGap } from "@/lib/gap";
import { tone, type Metric, type Tone } from "@/lib/metrics";
import { cn } from "@/lib/utils";

const HALF_NOTE = 160; // px, about half as wide as the longest note

const FILLS: Record<Tone, string> = { good: "fill-good/35", bad: "fill-bad/35", neutral: "fill-previous/35" };

type Props = {
  dates: string[];
  now: (number | null)[];
  before: (number | null)[];
  better: Metric["better"];
  /** Says what happened on the day with the biggest difference. */
  describe: (index: number) => string;
};

/**
 * Colours the space between this period and the one before: amber where this
 * period did worse, green where it did better. Has to be inside a chart.
 */
export function ChartGap({ dates, now, before, better, describe }: Props) {
  const xScale = useXAxisScale();
  const yScale = useYAxisScale();
  const plot = usePlotArea();
  const first = xScale?.(dates[0]);
  const last = xScale?.(dates[dates.length - 1]);
  if (!yScale || !plot || first === undefined || last === undefined || dates.length < 2) return null;

  const x = (index: number) => first + (index / (dates.length - 1)) * (last - first);
  const y = (value: number) => yScale(value) ?? 0;
  const widest = widestGap(now, before);

  return (
    // The lines are drawn first. A new key starts the fade again when the numbers change.
    <g key={[...now, ...before].join()} aria-hidden="true" className="animate-[appear_.35s_.45s_backwards]">
      {gaps(now, before).map(({ above, outline }) => (
        <path
          key={outline[0].join()}
          d={`M${outline.map(([index, value]) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`).join("L")}Z`}
          className={FILLS[tone(above ? 1 : -1, better)]}
        />
      ))}
      {widest !== null && (
        <WidestDay
          x={x(widest)}
          top={y(Math.max(now[widest]!, before[widest]!))}
          bottom={y(Math.min(now[widest]!, before[widest]!))}
          plot={plot}
          tone={tone(now[widest]! > before[widest]! ? 1 : -1, better)}
          text={describe(widest)}
        />
      )}
    </g>
  );
}

type WidestDayProps = { x: number; top: number; bottom: number; plot: PlotArea; tone: Tone; text: string };

function WidestDay({ x, top, bottom, plot, tone, text }: WidestDayProps) {
  // Centred above the day, except near the edges of the chart.
  const anchor = x < plot.x + HALF_NOTE ? "start" : x > plot.x + plot.width - HALF_NOTE ? "end" : "middle";
  return (
    <>
      <line x1={x} x2={x} y1={plot.y - 8} y2={top} className="stroke-input" />
      <line
        x1={x}
        x2={x}
        y1={top}
        y2={bottom}
        strokeWidth={2}
        className={cn("stroke-muted-foreground", tone === "good" && "stroke-good", tone === "bad" && "stroke-bad")}
      />
      <text x={x} y={plot.y - 15} textAnchor={anchor} className="fill-muted-foreground text-[13px]">
        <tspan className="max-wide:hidden">Biggest gap, </tspan>
        <tspan className="fill-foreground font-bold">{text}</tspan>
      </text>
    </>
  );
}
