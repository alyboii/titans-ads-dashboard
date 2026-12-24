import { Eye, LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";

/**
 * The black sidebar and the main area. "nav" goes between the name and the user.
 * Without an email the name is still loading. Null: this page does not know who is signed in.
 */
export function Shell({ email, nav, children }: { email?: string | null; nav?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh pl-(--slab) wide:grid wide:grid-cols-[var(--sidebar)_minmax(0,1fr)]">
      <aside className="flex flex-wrap items-center justify-between bg-sidebar pt-[18px] pb-2 wide:sticky wide:top-0 wide:h-dvh wide:flex-col wide:flex-nowrap wide:items-stretch wide:justify-start wide:overflow-y-auto wide:pt-[22px] wide:pb-4">
        <Wordmark className="px-5 pb-4 text-[23px] wide:pb-6" />
        <div className="order-last w-full wide:order-none">{nav}</div>
        <div className="grid min-w-0 gap-3 px-5 pb-4 text-[13px] text-muted-foreground wide:mt-auto wide:pt-4 wide:pb-0">
          <p className="hidden gap-2 text-subtle wide:flex">
            <Eye aria-hidden="true" className="mt-0.5 size-4" />
            Read-only access
          </p>
          <div className="flex min-w-0 items-center justify-between gap-2 wide:border-t wide:pt-3">
            {email ? (
              <span className="hidden truncate min-[420px]:inline" title={email}>
                {email}
              </span>
            ) : (
              <span className={email === null ? undefined : "h-3 w-32 rounded-sm bg-card"} />
            )}
            <form action="/logout" method="post">
              <Button variant="ghost" size="icon" aria-label="Sign out" title="Sign out">
                <LogOut aria-hidden="true" />
              </Button>
            </form>
          </div>
        </div>
      </aside>
      <main className="max-w-[1560px] min-w-0 px-4 pt-5 pb-10 wide:px-8 wide:pt-6 wide:pb-14">{children}</main>
    </div>
  );
}

const Block = ({ className }: { className: string }) => (
  <div className={`animate-pulse rounded-sm bg-card ${className}`} />
);

/** Same outline as the finished page, so nothing jumps when the data arrives. */
export function MainSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading ad data</span>
      <Block className="h-6 w-40" />
      <Block className="mt-2 h-4 w-80 max-w-full" />
      <Block className="mt-5 h-9 w-full max-w-[680px]" />
      <Block className="mt-7 h-9 w-full max-w-[640px]" />
      <Block className="mt-3 mb-7 h-4 w-96 max-w-full" />
      <Block className="mt-[18px] h-[112px]" />
      <Block className="mt-7 h-[420px]" />
    </div>
  );
}
