import * as React from "react";
import { cn } from "@/lib/utils";

// Based on shadcn/ui (MIT).
export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-[46px] w-full min-w-0 rounded-sm border border-input bg-sidebar px-3.5 text-[15px] placeholder:text-subtle aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}
