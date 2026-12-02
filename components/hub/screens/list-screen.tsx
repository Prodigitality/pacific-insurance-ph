"use client";

/**
 * Generic filterable + sortable list screen. Presentational shell used by the
 * live list screens (operations, payments, commissions); callers supply the data.
 * A viewport work surface (DESIGN.md): header, figures and toolbar stay put while
 * the rows scroll inside the card.
 */
import { Menu } from "@base-ui/react/menu";
import { useMemo, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { escapeCsv } from "@/lib/exports/sheet-utils";
import { cn } from "@/lib/utils";
import { Btn, Card, GlanceBand, PageHead, type Stat } from "../primitives";

export type { Stat };
import { I } from "../icons";
import { Row, Table, Td, Th, useSort } from "../table";

/** Filterable rows carry optional `_filter` / `_filter2` buckets used by the chip filters. */
export type FilterableRow = { _filter?: string; _filter2?: string };

export interface Column<T> {
  k: keyof T;
  /** Sort by a separate raw value while displaying/exporting `k`. */
  sortKey?: keyof T;
  label: string;
  num?: boolean;
}

interface ListScreenProps<T extends FilterableRow> {
  title: string;
  sub: ReactNode;
  icon: LucideIcon;
  stats?: Stat[];
  filters?: string[];
  /** Chip selected on first render; defaults to All. */
  defaultFilter?: string;
  /** Custom chip matching, e.g. one chip spanning several statuses. Defaults to `_filter` equality. */
  filterMatches?: (row: T, filter: string) => boolean;
  /** Second filter dimension, shown in the Filters popover. */
  filters2?: string[];
  filters2Label?: string;
  /** Extra row predicate, ANDed after the chip filters and before text search; `rows` still drives counts. */
  rowMatches?: (row: T) => boolean;
  /** Extra filter controls placed in the toolbar itself, right after search. */
  toolbarFilters?: ReactNode;
  rows: T[];
  columns: Column<T>[];
  defaultSort: { key: keyof T; dir: "asc" | "desc" };
  renderRow: (row: T) => ReactNode;
  primaryAction?: string;
  /** Fired by the primary action button (wired screens open a drawer here). */
  onPrimary?: () => void;
  secondaryActions?: ReactNode;
  /** Sibling-view switch (e.g. Collections / Commissions), first in the header actions beside Export. */
  viewSwitch?: ReactNode;
  emptyText?: string;
}

const triggerCls = (active: boolean) =>
  cn(
    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25 data-[popup-open]:border-brand",
    active ? "border-brand bg-brand-soft text-brand-hover" : "border-border-strong bg-card text-muted-foreground hover:text-foreground",
  );

/** A dropdown of mutually exclusive filter values, each with its row count; portalled so the list never clips it. */
function FilterMenu({ label, options, value, onChange, count }: {
  label: ReactNode;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  count: (option: string) => number;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger className={triggerCls(value !== "All" && options.includes(value))}>
        {label}
        <I.chevDown size={14} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="start" sideOffset={6} className="z-50 outline-none">
          <Menu.Popup className="max-h-[min(420px,70vh)] w-[240px] overflow-y-auto rounded-lg border border-border bg-card p-1 shadow-pop outline-none">
            <Menu.RadioGroup value={value} onValueChange={(v) => onChange(v as string)}>
              {options.map((option) => (
                <Menu.RadioItem key={option} value={option} className="flex w-full cursor-default items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] text-foreground outline-none data-[highlighted]:bg-hover">
                  <span className="grid size-4 place-items-center">
                    <Menu.RadioItemIndicator><I.check size={14} className="text-brand-hover" /></Menu.RadioItemIndicator>
                  </span>
                  <span className="flex-1">{option}</span>
                  <span className="text-[12px] tabular-nums text-muted-foreground">{count(option)}</span>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** How many leading status filters (after All) sit in the segmented control; the rest go behind More. */
const SEGMENTED_STATUSES = 3;

export function ListScreen<T extends FilterableRow>({
  title,
  sub,
  icon,
  stats,
  filters,
  defaultFilter,
  filterMatches,
  filters2,
  filters2Label,
  rowMatches,
  toolbarFilters,
  rows,
  columns,
  defaultSort,
  renderRow,
  primaryAction,
  onPrimary,
  secondaryActions,
  viewSwitch,
  emptyText,
}: ListScreenProps<T>) {
  const [q, setQ] = useState("");
  const [activeFilter, setActiveFilter] = useState(defaultFilter ?? "All");
  const [activeFilter2, setActiveFilter2] = useState("All");
  /** Rows matching one status option, before the other filters; shown beside each option. */
  const statusCount = (f: string) => (f === "All" ? rows.length : rows.filter((r) => (filterMatches ? filterMatches(r, f) : r._filter === f)).length);

  let view = rows;
  if (filters && activeFilter !== "All") {
    view = view.filter((r) => (filterMatches ? filterMatches(r, activeFilter) : r._filter === activeFilter));
  }
  if (filters2 && activeFilter2 !== "All") view = view.filter((r) => r._filter2 === activeFilter2);
  if (rowMatches) view = view.filter(rowMatches);
  if (q.trim()) {
    const ql = q.toLowerCase();
    view = view.filter((r) =>
      Object.values(r as Record<string, unknown>).some((v) => String(v).toLowerCase().includes(ql)),
    );
  }
  const { sorted, sort, toggle } = useSort(view, defaultSort.key, defaultSort.dir);
  const nameColumnIndex = columns.findIndex((c) => String(c.k) === "clientName") + 1;
  const stickyNameColumn = nameColumnIndex === 1 || nameColumnIndex === 2 ? nameColumnIndex : undefined;

  const exportCsv = useMemo(
    () => () => {
      const lines = [
        columns.map((c) => escapeCsv(c.label)).join(","),
        ...sorted.map((r) =>
          columns.map((c) => escapeCsv((r as Record<string, unknown>)[String(c.k)])).join(","),
        ),
      ];
      const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${title.toLowerCase().replace(/\s+/g, "-")}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    },
    [columns, sorted, title],
  );

  return (
    <div className="viewport-page flex h-full min-h-0 flex-col overflow-y-auto">
      <PageHead
        icon={icon}
        title={title}
        sub={sub}
        actions={
          <>
            {viewSwitch}
            <Btn onClick={exportCsv}>
              <I.download size={15} /> Export
            </Btn>
            {secondaryActions}
            {primaryAction && (
              <Btn variant="primary" onClick={onPrimary}>
                <I.plus size={15} /> {primaryAction}
              </Btn>
            )}
          </>
        }
      />
      {/* PageHead hides its actions below 900px; the view switch is navigation, so it stays reachable. */}
      {viewSwitch && <div className="mb-3 shrink-0 min-[901px]:hidden">{viewSwitch}</div>}

      <Card className="flex min-h-[280px] flex-1 flex-col overflow-hidden">
        {stats && <GlanceBand stats={stats} />}
        {/* One line: search, page filters (e.g. Renewal date), status segments + More, second filter, count. */}
        <div className="flex shrink-0 items-center gap-2.5 border-b border-border-soft px-4 py-[11px] max-[900px]:flex-wrap">
          <div className="flex h-9 min-w-[160px] max-w-[300px] flex-1 items-center gap-2.5 rounded-md border border-border-strong bg-surface px-3 text-muted-foreground focus-within:border-brand focus-within:ring-[3px] focus-within:ring-brand/20 max-[900px]:max-w-none">
            <I.search size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${title.toLowerCase()}…`} aria-label={`Search ${title.toLowerCase()}`} className="w-full bg-transparent text-[13px] text-foreground outline-none placeholder:text-subtle" />
          </div>
          {toolbarFilters}
          {filters && (
            <div className="flex shrink-0 items-center gap-1.5">
              <div role="group" aria-label="Status" className="flex rounded-md border border-border bg-surface-3 p-0.5">
                {["All", ...filters].slice(0, SEGMENTED_STATUSES + 1).map((f) => (
                  <button key={f} type="button" aria-pressed={activeFilter === f} onClick={() => setActiveFilter(f)} className={cn("inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-[5px] px-2.5 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30", activeFilter === f ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground")}>
                    {f}
                    <span className="text-[11px] tabular-nums text-subtle">{statusCount(f)}</span>
                  </button>
                ))}
              </div>
              {filters.length > SEGMENTED_STATUSES && (
                <FilterMenu
                  label={filters.slice(SEGMENTED_STATUSES).includes(activeFilter) ? activeFilter : "More"}
                  options={filters.slice(SEGMENTED_STATUSES)}
                  value={activeFilter}
                  onChange={setActiveFilter}
                  count={statusCount}
                />
              )}
            </div>
          )}
          {filters2 && (
            <FilterMenu
              label={<>{filters2Label ?? "Filter"}: <span className="font-bold">{activeFilter2}</span></>}
              options={["All", ...filters2]}
              value={activeFilter2}
              onChange={setActiveFilter2}
              count={(f) => (f === "All" ? rows.length : rows.filter((r) => r._filter2 === f).length)}
            />
          )}
          <span className="ml-auto shrink-0 whitespace-nowrap text-[12.5px] font-semibold text-subtle">{sorted.length} of {rows.length}</span>
        </div>

        <Table stickyNameColumn={stickyNameColumn} className="min-h-0 flex-1 overflow-auto overscroll-contain">
          <thead>
            <tr>
              {columns.map((c) => (
                <Th key={String(c.k)} label={c.label} k={c.sortKey ?? c.k} sort={sort} toggle={toggle} num={c.num} />
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-[13px] text-subtle">
                  {rows.length === 0 ? (emptyText ?? "No matching records.") : "No matching records."}
                </td>
              </tr>
            )}
            {sorted.map((r) => renderRow(r))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}

export { Row, Td };
