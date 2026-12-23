import { ArrowDown, ArrowUp, CircleCheck, CircleSlash, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { Finding } from "@/lib/findings";
import { cn } from "@/lib/utils";

const ICONS = { up: ArrowUp, down: ArrowDown, steady: CircleCheck, warning: TriangleAlert, none: CircleSlash };

type Props = {
  findings: Finding[];
  onCampaign: (id: string) => void;
  /** Claude's text goes above the points. They stay, so the two can be compared. */
  summary: ReactNode;
};

export function WhatChanged({ findings, onCampaign, summary }: Props) {
  return (
    <section className="border-t pt-[22px] roomy:border-t-0 roomy:border-l roomy:pt-0 roomy:pl-7">
      <h2 className="text-[17px] leading-8 font-black">What changed</h2>
      {summary}
      {findings.length === 0 && (
        <p className="mt-2.5 text-muted-foreground">There is no earlier period with conversions to compare with.</p>
      )}
      <ul className="mt-2.5 grid gap-4">
        {findings.map(({ tone, icon, title, text, campaignId }) => {
          const Icon = ICONS[icon];
          return (
            <li key={`${campaignId} ${title}`} className="grid grid-cols-[16px_1fr] gap-2.5">
              <Icon
                aria-hidden="true"
                className={cn("mt-[3px] size-4 text-subtle", tone === "good" && "text-good", tone === "bad" && "text-bad")}
              />
              <div>
                <h3 className="font-bold">{title}</h3>
                <p className="text-muted-foreground">{text}</p>
                {campaignId && (
                  <button
                    type="button"
                    onClick={() => onCampaign(campaignId)}
                    aria-label={`Show campaign ${title}`}
                    className="mt-[3px] text-[13px] font-bold underline decoration-input underline-offset-[3px] hover:decoration-current"
                  >
                    Show campaign
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
