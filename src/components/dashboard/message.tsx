import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** Takes the place of the numbers when there are none: what happened, and what to do. */
export function Message({
  icon: Icon,
  title,
  children,
  detail,
  page = false,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  detail?: string;
  /** True if nothing else on the page has a heading. */
  page?: boolean;
}) {
  const Heading = page ? "h1" : "h2";
  return (
    <section className="max-w-[560px] py-12 wide:py-[72px]">
      <Icon aria-hidden="true" className="mb-[18px] size-7 text-bad" />
      <Heading className="mb-2.5 text-2xl leading-tight font-black">{title}</Heading>
      <div className="grid max-w-[58ch] justify-items-start gap-3 text-muted-foreground">{children}</div>
      {detail && <p className="mt-5 text-[13px] text-subtle">{detail}</p>}
    </section>
  );
}
