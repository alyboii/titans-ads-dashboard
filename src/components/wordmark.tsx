import { cn } from "@/lib/utils";

// Set in type, because the brief shows the name as text and no logo file was supplied.
export function Wordmark({ className }: { className?: string }) {
  return (
    // Line height comes last, because a text size in className would reset it.
    <div className={cn("font-black tracking-[-0.005em]", className, "leading-[0.86]")}>
      TITANS
      <br />
      <span className="-ml-[0.055em]">MEDIA</span>
    </div>
  );
}
