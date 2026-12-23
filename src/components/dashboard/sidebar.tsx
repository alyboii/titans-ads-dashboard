"use client";

import { Select } from "@/components/ui/select";
import { sharedCurrency, totals, type Business, type ComparedRange } from "@/lib/ads";
import { formatMetric } from "@/lib/format";
import type { AccountReport, ProblemKind } from "@/lib/report";
import { cn } from "@/lib/utils";
import { PROBLEM_ICONS } from "./problem-icon";

type Props = {
  businesses: Business[];
  business: Business;
  /** Missing while the numbers are loading. The names are already known. */
  numbers?: { accounts: AccountReport[]; range: ComparedRange };
  accountId: string | null;
  onBusiness: (id: string) => void;
  onAccount: (id: string | null) => void;
};

export function Sidebar({ businesses, business, numbers, accountId, onBusiness, onAccount }: Props) {
  const spend = (accounts: AccountReport[]) => {
    const currency = sharedCurrency(accounts.map(({ account }) => account));
    const campaigns = accounts.flatMap(({ campaigns }) => campaigns ?? []);
    if (!numbers || !currency || !campaigns.length) return null;
    return formatMetric(totals(campaigns, numbers.range).spend, "money", currency);
  };

  return (
    <nav aria-label="Business and ad account">
      <label htmlFor="business" className="block px-5 pb-1.5 text-xs font-bold text-subtle">
        Business
      </label>
      <Select
        id="business"
        className="px-3.5 pb-3.5 wide:pb-[22px] [&>svg]:top-[18px] [&>svg]:right-6"
        value={business.id}
        onChange={(event) => onBusiness(event.target.value)}
      >
        {businesses.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </Select>

      <h2 className="px-5 pb-1.5 text-xs font-bold text-subtle">Ad accounts</h2>
      <ul className="relative flex gap-1.5 overflow-x-auto px-3.5 pb-2 wide:block wide:px-0 wide:pb-0">
        <Item
          name="All accounts"
          amount={numbers && spend(numbers.accounts)}
          current={accountId === null}
          onClick={() => onAccount(null)}
        />
        {business.accounts.map(({ id, name }) => {
          const entry = numbers?.accounts.find(({ account }) => account.id === id);
          return (
            <Item
              key={id}
              name={name}
              amount={entry && spend([entry])}
              missing={entry && !entry.campaigns ? entry.problem?.kind : undefined}
              current={accountId === id}
              onClick={() => onAccount(id)}
            />
          );
        })}
      </ul>
    </nav>
  );
}

function Item({
  name,
  amount,
  missing,
  current,
  onClick,
}: {
  name: string;
  amount?: string | null;
  /** Why there are no numbers for this account. */
  missing?: ProblemKind;
  current: boolean;
  onClick: () => void;
}) {
  const Icon = missing && PROBLEM_ICONS[missing];
  return (
    <li className="flex-none">
      <button
        type="button"
        aria-current={current}
        onClick={onClick}
        className={cn(
          "relative flex w-full items-center justify-between gap-2 px-3.5 py-[9px] text-left text-[13px] whitespace-nowrap text-muted-foreground hover:bg-[#101010] hover:text-foreground wide:px-5",
          current &&
            "bg-background font-bold text-foreground before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-brand-bright hover:bg-background",
        )}
      >
        <span className="truncate">{name}</span>
        {Icon ? (
          <>
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            <span className="sr-only">{missing === "permission" ? "No access" : "No data"}</span>
          </>
        ) : (
          <span className="hidden font-normal text-subtle tabular-nums wide:inline">
            {amount === undefined ? "" : (amount ?? "–")}
          </span>
        )}
      </button>
    </li>
  );
}
