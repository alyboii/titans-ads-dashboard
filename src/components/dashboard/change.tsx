import { ArrowDown, ArrowUp } from "lucide-react";
import { formatChange } from "@/lib/format";
import { tone, type Metric } from "@/lib/metrics";
import { cn } from "@/lib/utils";

/** "↑ 4.8%". Green is good news and amber is bad news, whichever way the arrow points. */
export function Change({ value, better }: { value: number | null; better: Metric["better"] }) {
  if (value === null) return <span className="text-[13px] text-subtle">No comparison</span>;
  const Arrow = value >= 0 ? ArrowUp : ArrowDown;
  const news = tone(value, better);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-[3px] text-[13px] font-bold whitespace-nowrap text-muted-foreground tabular-nums",
        news === "good" && "text-good",
        news === "bad" && "text-bad",
      )}
    >
      <Arrow aria-hidden="true" strokeWidth={3} className="size-[13px]" />
      <span className="sr-only">{value >= 0 ? "Up" : "Down"}</span>
      {formatChange(value)}
    </span>
  );
}
