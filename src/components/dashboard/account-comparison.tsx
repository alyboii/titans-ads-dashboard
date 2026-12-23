import { sharedCurrency, totals, type ComparedRange } from "@/lib/ads";
import { formatMetric } from "@/lib/format";
import type { AccountReport } from "@/lib/report";
import { cn } from "@/lib/utils";
import { PROBLEM_ICONS } from "./problem-icon";

type Props = { accounts: AccountReport[]; range: ComparedRange; selectedId: string | null };

/** All accounts of the business, whatever is chosen, so there is something to compare with. */
export function AccountComparison({ accounts, range, selectedId }: Props) {
  const rows = accounts
    .map(({ account, campaigns, problem }) => ({
      account,
      sum: campaigns && totals(campaigns, range),
      Icon: PROBLEM_ICONS[problem?.kind ?? "unexpected"],
    }))
    .toSorted((a, b) => (b.sum?.spend ?? -1) - (a.sum?.spend ?? -1));
  const most = Math.max(...rows.map(({ sum }) => sum?.spend ?? 0));
  // A bar for 100 lira next to a bar for 100 euros would mislead.
  const comparable = sharedCurrency(accounts.map(({ account }) => account)) !== null;

  return (
    <section>
      <h2 className="text-[17px] leading-8 font-black">Accounts side by side</h2>
      <table className="mt-3 w-full border-collapse text-right tabular-nums">
        <thead>
          <tr className="border-b text-[13px] text-muted-foreground [&>th]:py-2.5">
            <th scope="col" className="text-left">Account</th>
            <th scope="col" className="w-[92px]">Spend</th>
            <th scope="col" className="w-[92px]">CPA</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ account, sum, Icon }) => (
            <tr
              key={account.id}
              className={cn("relative border-b align-top font-normal", account.id === selectedId && "font-bold")}
            >
              <th scope="row" className={cn("pt-2.5 pb-[22px] text-left", account.id !== selectedId && "font-normal")}>
                {account.name}
                {sum && comparable && most > 0 && (
                  // Placed inside the row, so it spans all three columns.
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute bottom-2.5 left-0 h-2 rounded-r-lg bg-[#7a7a7a] transition-[width] duration-500",
                      account.id === selectedId && "bg-brand-bright",
                    )}
                    style={{ width: `${(sum.spend / most) * 100}%` }}
                  />
                )}
              </th>
              {sum ? (
                <>
                  <td className="py-2.5">{formatMetric(sum.spend, "money", account.currency)}</td>
                  <td className="py-2.5">{formatMetric(sum.cpa, "price", account.currency)}</td>
                </>
              ) : (
                <td colSpan={2} className="py-2.5 text-[13px] text-subtle">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon aria-hidden="true" className="size-3.5" />
                    Not included
                  </span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
