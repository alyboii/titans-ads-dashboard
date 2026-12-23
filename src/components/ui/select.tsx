import { ChevronDown } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

/** The browser's own select, because it works best with keyboards and phones. */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <span className={cn("relative block", className)}>
      <select
        className="h-9 w-full appearance-none rounded-sm border bg-card pr-8 pl-3 text-[13px] font-bold text-ellipsis hover:border-input [&_optgroup]:bg-card [&_option]:bg-card"
        {...props}
      />
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-subtle"
      />
    </span>
  );
}
