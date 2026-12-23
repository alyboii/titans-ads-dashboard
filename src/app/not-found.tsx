import { MapPinOff } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Message } from "@/components/dashboard/message";
import { Shell } from "@/components/dashboard/shell";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <Shell email={null}>
      <Message page icon={MapPinOff} title="This page does not exist">
        <p>The address may be old or mistyped.</p>
        <Link href="/" className={buttonVariants({ variant: "outline", className: "mt-2 text-foreground" })}>
          Go to the dashboard
        </Link>
      </Message>
    </Shell>
  );
}
