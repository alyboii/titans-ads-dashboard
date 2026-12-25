"use client";

import { Database, FileText, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatAge } from "@/lib/format";
import { cn } from "@/lib/utils";

const STEP = 15_000;
const tick = (onChange: () => void) => {
  const timer = setInterval(onChange, STEP);
  return () => clearInterval(timer);
};

/** The current time, moving on every few seconds so "4 min ago" stays true. */
function useNow(serverTime: number): number {
  return useSyncExternalStore(
    tick,
    () => Math.ceil(Date.now() / STEP) * STEP,
    () => serverTime,
  );
}

type Props = {
  title: string;
  subtitle: string;
  sample: boolean;
  /** When the oldest numbers on the page came from Meta. */
  savedAt: number | null;
  serverTime: number;
  /** The address of the weekly report for the business or account in view. */
  weeklyPath: string;
  refreshing: boolean;
  refreshFailed: boolean;
  onRefresh: () => void;
};

export function Header(props: Props) {
  const now = useNow(props.serverTime);
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-xl leading-[1.2] font-black">{props.title}</h1>
        <p className="mt-0.5 text-muted-foreground">{props.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3.5 text-[13px] text-muted-foreground">
        {props.sample && (
          <span
            title="Invented businesses in Meta's format. Add an access token on the server to see real ones."
            className="flex items-center gap-1.5 rounded-sm border border-input px-2 py-1 text-foreground"
          >
            <Database aria-hidden="true" className="size-3.5" />
            Sample data
          </span>
        )}
        {/* Only a failure is read out. The age changes every minute and would interrupt all the time. */}
        <span role={props.refreshFailed ? "alert" : undefined} className={cn("empty:-ml-3.5", props.refreshFailed && "text-bad")}>
          {props.refreshFailed
            ? "Refresh failed, try again"
            : props.savedAt !== null && `Updated ${formatAge(props.savedAt, now)}`}
        </span>
        <Link href={props.weeklyPath} prefetch={false} className={cn(buttonVariants({ variant: "outline" }), "text-foreground")}>
          <FileText aria-hidden="true" />
          Weekly report
        </Link>
        <Button
          variant="outline"
          className="text-foreground"
          onClick={props.onRefresh}
          aria-disabled={props.refreshing}
        >
          <RefreshCw aria-hidden="true" className={cn(props.refreshing && "animate-spin")} />
          Refresh
        </Button>
      </div>
    </header>
  );
}
