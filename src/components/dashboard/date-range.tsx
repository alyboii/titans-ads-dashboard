"use client";

import * as Popover from "@radix-ui/react-popover";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { DayPicker, type DateRange as Days } from "react-day-picker";
import { Button } from "@/components/ui/button";
import type { Range } from "@/lib/ads";
import { countDays, coverageProblem, firstDay, lastFullDay, MAX_DAYS, rangeProblem } from "@/lib/dates";
import { pickedRange, PRESETS, type Filters } from "@/lib/filters";
import { formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";

type Props = {
  filters: Filters;
  timeZones: string[];
  onChange: (change: Partial<Filters>) => void;
};

const segment =
  "flex h-full flex-auto items-center justify-center gap-2 px-2 text-[13px] font-bold whitespace-nowrap text-muted-foreground not-first:border-l hover:text-foreground aria-pressed:bg-foreground aria-pressed:text-black wide:px-3.5";

export function DateRange({ filters, timeZones, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const picked = pickedRange(filters);

  return (
    <div role="group" aria-label="Period" className="flex h-9 w-full rounded-sm border bg-card wide:w-auto">
      {PRESETS.map((days) => (
        <button
          key={days}
          type="button"
          className={segment}
          aria-pressed={!picked && filters.days === days}
          onClick={() => onChange({ days, since: null, until: null })}
        >
          <span>
            <span className="max-[560px]:sr-only">Last </span>
            {days} days
          </span>
        </button>
      ))}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button type="button" className={segment} aria-pressed={picked !== null}>
            <CalendarDays aria-hidden="true" className="size-4" />
            {picked ? `${formatDay(picked.since)} to ${formatDay(picked.until)}` : "Custom"}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={8}
            collisionPadding={12}
            aria-label="Choose a period"
            className="z-40 rounded-md border border-input bg-black p-4 data-[state=open]:animate-[popover-in_.16s_ease-out]"
          >
            <Calendar
              picked={picked}
              timeZones={timeZones}
              onApply={(range) => {
                onChange(range);
                setOpen(false);
              }}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}

// The calendar works with local dates, the rest of the app with "2026-12-22".
const toDate = (day: string) => {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
};
const toDay = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");

const longDay = new Intl.DateTimeFormat("en-GB", { dateStyle: "full" });

function Calendar({
  picked,
  timeZones,
  onApply,
}: {
  picked: Range | null;
  timeZones: string[];
  onApply: (range: Range) => void;
}) {
  const [now] = useState(() => new Date());
  const first = toDate(firstDay(now));
  const last = toDate(lastFullDay(timeZones, now));
  const [days, setDays] = useState<Days | undefined>(
    picked ? { from: toDate(picked.since), to: toDate(picked.until) } : undefined,
  );
  // The calendar only exists after a click, so the window is there. Phones have room for one month.
  const [months] = useState(() => (window.matchMedia("(max-width: 640px)").matches ? 1 : 2));
  const end = picked ? toDate(picked.until) : last;
  const range = days?.from && days.to ? { since: toDay(days.from), until: toDay(days.to) } : null;
  const problem = range && (rangeProblem(range) ?? coverageProblem(range, now));

  return (
    <>
      <DayPicker
        mode="range"
        autoFocus
        weekStartsOn={1}
        showOutsideDays={false}
        numberOfMonths={months}
        selected={days}
        // Starting over on the third click is easier to follow than stretching the old range.
        onSelect={(next, day) => setDays(range || !days?.from ? { from: day, to: undefined } : next)}
        defaultMonth={new Date(end.getFullYear(), end.getMonth() + 1 - months)}
        startMonth={first}
        endMonth={last}
        disabled={[{ before: first }, { after: last }]}
        classNames={calendar}
        // "9 November" instead of "November 9th", so voice control finds the day by the number on it.
        labels={{ labelDayButton: (day, { selected }) => `${longDay.format(day)}${selected ? ", selected" : ""}` }}
        components={{
          Chevron: ({ orientation }) =>
            orientation === "left" ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />,
        }}
      />
      <div className="mt-4 flex items-center justify-between gap-4 border-t pt-4">
        <p role="status" className={cn("text-[13px] text-muted-foreground", problem && "text-bad")}>
          {problem ??
            (range
              ? `${countDays(range)} ${countDays(range) === 1 ? "day" : "days"}`
              : days?.from
                ? "Now choose the last day"
                : `Choose up to ${MAX_DAYS} days`)}
        </p>
        <Button disabled={!range || problem !== null} onClick={() => range && onApply(range)}>
          Show period
        </Button>
      </div>
    </>
  );
}

const calendar = {
  months: "relative flex gap-7",
  month_caption: "flex h-8 items-center justify-center font-bold",
  nav: "absolute inset-x-0 top-0 z-10 flex justify-between",
  button_previous: "grid size-8 place-items-center rounded-sm hover:bg-card aria-disabled:opacity-30",
  button_next: "grid size-8 place-items-center rounded-sm hover:bg-card aria-disabled:opacity-30",
  month_grid: "mt-2 border-collapse tabular-nums",
  weekday: "size-9 text-xs font-normal text-subtle",
  day: "p-0 text-center",
  day_button: "size-9 rounded-sm text-[13px] hover:bg-card disabled:text-[#5c5c5c] disabled:hover:bg-transparent",
  // The empty cells before the 1st and after the last day are not part of the period.
  range_start: "bg-card data-hidden:bg-transparent rounded-l-sm [&>button]:bg-primary! [&>button]:font-bold",
  range_end: "bg-card data-hidden:bg-transparent rounded-r-sm [&>button]:bg-primary! [&>button]:font-bold",
  range_middle: "bg-card data-hidden:bg-transparent",
};
