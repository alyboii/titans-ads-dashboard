"use client";

import { CircleOff } from "lucide-react";
import { Message } from "@/components/dashboard/message";
import { Shell } from "@/components/dashboard/shell";
import { Button } from "@/components/ui/button";

/** For mistakes in this app. Problems with Meta have their own messages. */
export default function DashboardError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <Shell email={null}>
      <Message
        page
        icon={CircleOff}
        title="Something went wrong here"
        // Next.js writes the same code next to the full error in the server log.
        detail={error.digest && `For support: error ${error.digest}`}
      >
        <p>The dashboard could not show this page. The fault is on our side, not in your ad accounts.</p>
        <Button variant="outline" className="mt-2 text-foreground" onClick={retry}>
          Try again
        </Button>
      </Message>
    </Shell>
  );
}
