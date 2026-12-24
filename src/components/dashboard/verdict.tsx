import type { VerdictText } from "@/lib/findings";

/** The answer first. The chart below is the evidence for it. */
export function Verdict({ title, text }: VerdictText) {
  return (
    <div className="pt-2 pb-6">
      <h2 className="text-[26px] leading-[1.15] font-black tracking-[-0.015em] text-balance wide:text-[34px]">{title}</h2>
      <p className="mt-2 text-[15px] text-muted-foreground">{text}</p>
    </div>
  );
}
