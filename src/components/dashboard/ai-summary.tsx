"use client";

import { PenLine } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import type { SummaryView } from "@/lib/api";
import type { Writer } from "@/lib/summary";
import { useSummary } from "./use-summary";

type Props = { writer: Writer; businessId: string; view: SummaryView; dataFrom: number | null };

export function AiSummary({ writer, businessId, view, dataFrom }: Props) {
  const { data, error, isFetching, refetch } = useSummary(businessId, view, dataFrom);
  const box = useRef<HTMLDivElement>(null);

  const write = async () => {
    if (isFetching) return;
    const { isSuccess } = await refetch();
    // The button is gone now. Without this, keyboard users would start at the top again.
    if (isSuccess) box.current?.focus();
  };

  return (
    <div ref={box} tabIndex={-1} className="mt-2.5 mb-5 outline-none">
      {data ? (
        <article aria-label={`Summary by ${writer}`} className="rounded-sm bg-card p-4">
          <h3 className="leading-snug font-black">{data.headline}</h3>
          <p className="mt-1.5 text-muted-foreground">{data.text}</p>
          {data.checks.length > 0 && (
            <>
              <h4 className="mt-3 text-[13px] font-bold">Worth checking</h4>
              <ul className="mt-1 grid list-disc gap-1 pl-4 text-[13px] text-muted-foreground marker:text-subtle">
                {data.checks.map((check) => (
                  <li key={check}>{check}</li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-3 border-t pt-2.5 text-[13px] text-subtle">
            The dashboard calculates the figures. {writer} only writes the wording and can be wrong.
          </p>
        </article>
      ) : (
        <>
          <Button variant="outline" className="h-8 w-full wide:w-auto" onClick={write} aria-disabled={isFetching}>
            <PenLine aria-hidden="true" className={isFetching ? "animate-pulse" : undefined} />
            {isFetching ? `${writer} is writing…` : error ? `Try ${writer} again` : `Summarize with ${writer}`}
          </Button>
          {error && !isFetching && (
            <p role="alert" className="mt-2 text-[13px] text-bad">
              {"message" in error.error ? error.error.message : "The numbers for this summary could not be loaded."}
            </p>
          )}
        </>
      )}
    </div>
  );
}
