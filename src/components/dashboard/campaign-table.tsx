"use client";

import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, CirclePause, TriangleAlert } from "lucide-react";
import { useMemo } from "react";
import { totals, type CampaignStatus, type ComparedRange, type Totals } from "@/lib/ads";
import { STATUS_LABELS } from "@/lib/filters";
import { EMPTY, formatMetric } from "@/lib/format";
import { change, METRICS } from "@/lib/metrics";
import type { CampaignRow } from "@/lib/selection";
import { cn } from "@/lib/utils";
import { Change } from "./change";

type Row = {
  campaign: CampaignRow;
  now: Totals;
  cpaChange: number | null;
  /** Spend as a part of the highest spend in the table. */
  shareOfMost: number;
};

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { basic: sortFn_basic, text: sortFn_text },
});
const helper = createColumnHelper<typeof features, Row>();

const columns = helper.columns([
  helper.accessor(({ campaign }) => campaign.name, {
    id: "name",
    header: "Campaign",
    sortFn: "text",
    sortDescFirst: false,
  }),
  helper.accessor(({ campaign }) => campaign.status, {
    id: "status",
    header: "Status",
    sortFn: "text",
    sortDescFirst: false,
    cell: ({ row }) => <Status status={row.original.campaign.status} />,
  }),
  ...METRICS.map(({ key, label, kind }) =>
    // Campaigns without a value go last in both directions. The table does that for undefined.
    helper.accessor(({ now }) => now[key] ?? undefined, {
      id: key,
      header: label,
      sortFn: "basic",
      sortUndefined: "last",
      sortDescFirst: true,
      cell: ({ row }) => {
        const text = formatMetric(row.original.now[key], kind, row.original.campaign.account.currency);
        return key === "spend" ? <Spend share={row.original.shareOfMost}>{text}</Spend> : text;
      },
    }),
  ),
  helper.accessor(({ cpaChange }) => cpaChange ?? undefined, {
    id: "cpaChange",
    header: "CPA change",
    sortFn: "basic",
    sortUndefined: "last",
    sortDescFirst: true,
    cell: ({ row }) =>
      row.original.cpaChange === null ? EMPTY : <Change value={row.original.cpaChange} better="down" />,
  }),
]);

type Props = {
  campaigns: CampaignRow[];
  range: ComparedRange;
  compare: boolean;
  currency: string;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
};

export function CampaignTable({ campaigns, range, compare, currency, selectedId, onSelect }: Props) {
  const data = useMemo<Row[]>(() => {
    const rows = campaigns.map((campaign) => {
      const now = totals([campaign], range);
      return { campaign, now, cpaChange: change(now.cpa, totals([campaign], range.previous).cpa) };
    });
    const most = Math.max(...rows.map(({ now }) => now.spend));
    return rows.map((row) => ({ ...row, shareOfMost: most > 0 ? row.now.spend / most : 0 }));
  }, [campaigns, range]);
  const table = useTable({
    features,
    columns,
    data,
    getRowId: ({ campaign }) => campaign.id,
    initialState: { sorting: [{ id: "spend", desc: true }] },
    enableSortingRemoval: false,
  });
  const shown = (columnId: string) => compare || columnId !== "cpaChange";
  const sum = totals(campaigns, range);

  return (
    <div className="relative mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label="Campaigns, scrolls sideways">
      <table className="w-full min-w-[1010px] border-collapse text-right whitespace-nowrap tabular-nums [&_td]:px-3 [&_th]:px-3">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} className="border-b text-[13px] text-muted-foreground">
              {group.headers
                .filter(({ column }) => shown(column.id))
                .map((header) => {
                  const sorted = header.column.getIsSorted();
                  const Arrow = sorted === "asc" ? ArrowUp : ArrowDown;
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : undefined}
                      className={cn(
                        "h-[38px] first:sticky first:left-0 first:bg-background",
                        isText(header.column.id) && "text-left",
                      )}
                    >
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className={cn("inline-flex items-center gap-1 py-1 font-bold hover:text-foreground", sorted && "text-foreground")}
                      >
                        <table.FlexRender header={header} />
                        {sorted && <Arrow aria-hidden="true" className="size-3" />}
                      </button>
                    </th>
                  );
                })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => {
            const { campaign } = row.original;
            const selected = campaign.id === selectedId;
            const toggle = () => onSelect(selected ? null : campaign.id);
            return (
              <tr
                key={row.id}
                // The name is a real button for the keyboard. The rest of the row is a bigger target.
                onClick={toggle}
                className={cn("group cursor-pointer border-b hover:bg-hover", selected && "bg-card hover:bg-card")}
              >
                {row
                  .getAllCells()
                  .filter(({ column }) => shown(column.id))
                  .map((cell) =>
                    cell.column.id === "name" ? (
                      <th
                        key={cell.id}
                        scope="row"
                        className={cn(
                          "sticky left-0 h-[52px] max-w-[220px] bg-background text-left font-normal group-hover:bg-hover wide:max-w-[340px]",
                          selected && "bg-card shadow-[inset_5px_0_0_var(--brand-bright)] group-hover:bg-card",
                        )}
                      >
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={(event) => {
                            event.stopPropagation();
                            toggle();
                          }}
                          className="block max-w-full truncate text-left leading-tight font-bold"
                        >
                          {campaign.name}
                        </button>
                        <span className="block truncate text-[13px] leading-tight text-subtle">
                          {campaign.objective}, {campaign.account.name}
                        </span>
                      </th>
                    ) : (
                      <td
                        key={cell.id}
                        className={cn(
                          "relative h-[52px]",
                          isText(cell.column.id) && "text-left",
                          cell.getValue() === undefined && "text-subtle",
                        )}
                      >
                        <table.FlexRender cell={cell} />
                      </td>
                    ),
                  )}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="font-black">
            <th scope="row" className="sticky left-0 h-[52px] bg-background text-left">
              {campaigns.length} {campaigns.length === 1 ? "campaign" : "campaigns"}
            </th>
            <td />
            {METRICS.map(({ key, kind }) => (
              <td key={key}>{formatMetric(sum[key], kind, currency)}</td>
            ))}
            {compare && (
              <td>
                <Change value={change(sum.cpa, totals(campaigns, range.previous).cpa)} better="down" />
              </td>
            )}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

const isText = (columnId: string) => columnId === "name" || columnId === "status";

/** The bar shows at a glance which campaigns the money goes to. */
function Spend({ share, children }: { share: number; children: string }) {
  return (
    <>
      {children}
      <span aria-hidden="true" className="absolute right-3 bottom-2 h-1 bg-previous/60" style={{ width: `${share * 72}px` }} />
    </>
  );
}

function Status({ status }: { status: CampaignStatus }) {
  const Icon = status === "WITH_ISSUES" ? TriangleAlert : status === "ACTIVE" ? null : CirclePause;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-[7px] text-[13px] text-muted-foreground",
        status === "WITH_ISSUES" && "text-bad",
      )}
    >
      {Icon ? <Icon aria-hidden="true" className="size-3.5" /> : <span className="size-2 rounded-full bg-good" />}
      {STATUS_LABELS[status]}
    </span>
  );
}
