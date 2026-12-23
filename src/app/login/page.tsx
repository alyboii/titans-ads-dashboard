import type { Metadata } from "next";
import { FallingWordmark } from "./falling-wordmark";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh grid-rows-[minmax(180px,38vh)_1fr] bg-sidebar pl-4 min-[821px]:grid-cols-[minmax(0,1fr)_minmax(360px,460px)] min-[821px]:grid-rows-1 min-[821px]:pl-0">
      <div className="flex items-end overflow-hidden px-5 pb-[22px] min-[821px]:pr-0 min-[821px]:pb-[clamp(28px,5vw,64px)] min-[821px]:pl-[calc(var(--slab-wide)+clamp(20px,3.4vw,52px))]">
        <FallingWordmark className="text-[23vw] tracking-[-0.035em] min-[821px]:text-[clamp(64px,14.2vw,250px)]" />
      </div>
      <section className="flex flex-col gap-5 bg-background px-5 py-7 min-[821px]:justify-center min-[821px]:p-[clamp(28px,4vw,56px)]">
        <h1 className="text-[30px] leading-[1.15] font-black">Sign in</h1>
        <p className="max-w-[34ch] text-muted-foreground">
          See how every Meta campaign is doing, across all the businesses you have access to.
        </p>
        <LoginForm />
        <p className="text-[13px] text-subtle">
          This dashboard only reads data. It cannot change campaigns or budgets.
        </p>
      </section>
    </main>
  );
}
