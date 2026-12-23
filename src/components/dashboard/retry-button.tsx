"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";

/** Asks the server for the page again. Used where the page itself could not be made. */
export function RetryButton() {
  const router = useRouter();
  const [checking, startChecking] = useTransition();
  return (
    <Button
      variant="outline"
      className="mt-2 text-foreground"
      aria-disabled={checking}
      onClick={() => !checking && startChecking(() => router.refresh())}
    >
      {checking ? "Checking…" : "Try again"}
    </Button>
  );
}
