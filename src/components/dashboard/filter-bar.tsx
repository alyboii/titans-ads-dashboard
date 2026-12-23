"use client";

import { Select } from "@/components/ui/select";
import type { CampaignStatus } from "@/lib/ads";
import { STATUS_LABELS, type Filters } from "@/lib/filters";
import type { CampaignRow, Selection } from "@/lib/selection";
import { DateRange } from "./date-range";

type Props = {
  filters: Filters;
  selection: Selection;
  timeZones: string[];
  onChange: (change: Partial<Filters>) => void;
};

export function FilterBar({ filters, selection, timeZones, onChange }: Props) {
  // Only statuses that exist here, so a choice never leads to an empty page.
  const statuses = new Set(selection.all.map(({ status }) => status));
  if (filters.status) statuses.add(filters.status);

  // Campaigns of different accounts often share a name.
  const accounts = [...new Set(selection.matching.map(({ account }) => account))];
  const option = ({ id, name }: CampaignRow) => (
    <option key={id} value={id}>
      {name}
    </option>
  );

  return (
    <div className="mt-5 mb-[18px] flex flex-wrap items-center gap-2.5">
      <Select
        aria-label="Campaign"
        className="w-[calc(50%-5px)] wide:w-[220px]"
        value={selection.campaign?.id ?? ""}
        onChange={(event) => onChange({ campaign: event.target.value || null })}
      >
        <option value="">All campaigns</option>
        {accounts.length > 1
          ? accounts.map((account) => (
              <optgroup key={account.id} label={account.name}>
                {selection.matching.filter((campaign) => campaign.account === account).map(option)}
              </optgroup>
            ))
          : selection.matching.map(option)}
      </Select>
      <Select
        aria-label="Status"
        className="w-[calc(50%-5px)] wide:w-[150px]"
        value={filters.status ?? ""}
        onChange={(event) =>
          onChange({ status: (event.target.value || null) as CampaignStatus | null, campaign: null })
        }
      >
        <option value="">Any status</option>
        {[...statuses].map((status) => (
          <option key={status} value={status}>
            {STATUS_LABELS[status]}
          </option>
        ))}
      </Select>

      <DateRange filters={filters} timeZones={timeZones} onChange={onChange} />

      <label className="flex w-full cursor-pointer items-center gap-2.5 text-[13px] wide:ml-auto wide:w-auto">
        <input
          type="checkbox"
          role="switch"
          checked={filters.compare}
          onChange={(event) => onChange({ compare: event.target.checked })}
          className="relative h-5 w-[34px] cursor-pointer appearance-none rounded-full bg-[#4a4a4a] transition-colors after:absolute after:top-[3px] after:left-[3px] after:size-3.5 after:rounded-full after:bg-white after:transition-transform checked:bg-primary checked:after:translate-x-3.5"
        />
        Compare with previous period
      </label>
    </div>
  );
}
