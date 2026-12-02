"use client";

import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { List } from "lucide-react";

import type { Client } from "@/lib/repositories/clients/client.entity";
import { cn } from "@/lib/utils";
import { ActivityDrawer, ActivityDrawerButton } from "../activity-drawer";
import { I } from "../icons";
import { followDays, toggleFilterValue, weightedValue } from "../lead-config";
import { useRecordNav } from "../nav";
import { AdvanceLeadModal, type AdvanceLeadPreset, type AdvanceLeadTarget } from "../overlays/advance-lead";
import { useOverlays } from "../overlays/overlay-provider";
import { Btn } from "../primitives";
import { LeadActivityFeed, LeadBoard, useProposalActions } from "./prospects/board-view";
import { LeadFilters } from "./prospects/filters";
import { ForecastView } from "./prospects/forecast-view";
import { ListView } from "./prospects/list-view";
import { FollowUpQueue, ProductInterest, ProposalTracking } from "./prospects/widgets";

/**
 * Lead Lifecycle over real clients rows at lifecycle_stage='Lead'. Every
 * stage/status change routes through the Advance-Lead popup. The page fits one
 * screen: a vertical tab rail (lead views, then follow-through panels) beside
 * one tab's content, which fills the rest and scrolls inside itself. Lead
 * activity opens in the shared right-side drawer.
 */

export interface LeadActivityRow {
  id: string;
  summary: string;
  actorName: string | null;
  when: string;
}

interface Props {
  leads: Client[];
  userNames: Record<string, string>;
  activity: LeadActivityRow[];
  /** Exit counters derived from all-time data (Converted / Lost). */
  exits: { converted: number; lost: number };
}

type TabId = "board" | "list" | "forecast" | "proposals" | "followups" | "products";

export function ProspectsLive({ leads, userNames, activity, exits }: Props) {
  const overlays = useOverlays();
  const { openContact } = useRecordNav();
  const proposals = useProposalActions();
  const [tab, setTab] = useState<TabId>("board");
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedProducts, setSelectedProducts] = useState<string[]>([]);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [renderedAt] = useState(() => Date.now());
  const [advance, setAdvance] = useState<{ lead: AdvanceLeadTarget; preset?: AdvanceLeadPreset } | null>(null);
  const [drillStage, setDrillStage] = useState<string | null>(null);
  const [drillMonth, setDrillMonth] = useState<string | null>(null);
  const [ownerF, setOwnerF] = useState("All");
  const [activityOpen, setActivityOpen] = useState(false);

  const productOptions = useMemo(
    () =>
      [...new Set(leads.map((lead) => lead.productInterest?.trim()).filter((value): value is string => !!value))].sort(
        (a, b) => a.localeCompare(b),
      ),
    [leads],
  );

  const filteredLeads = useMemo(
    () =>
      leads.filter((lead) => {
        if (selectedStatuses.length > 0 && !selectedStatuses.includes(lead.leadStatus ?? "New")) return false;
        if (selectedProducts.length > 0 && !selectedProducts.includes(lead.productInterest?.trim() ?? "")) return false;
        if (overdueOnly && (followDays(lead.nextFollowUpDate) ?? 0) >= 0) return false;
        return true;
      }),
    [leads, overdueOnly, selectedProducts, selectedStatuses],
  );
  const target = (l: Client): AdvanceLeadTarget => ({
    clientId: l.id,
    name: l.fullName,
    referenceNo: l.referenceNo,
    stage: l.leadStage,
    status: l.leadStatus,
    estPremium: l.estPremium,
    familySize: l.familySize,
    productInterest: l.productInterest,
    coverageTier: l.coverageTier,
    selectVariant: l.selectVariant,
  });

  /* ---------- derived numbers ---------- */
  const weightedTotal = filteredLeads.reduce((a, l) => a + weightedValue(l.leadStage, l.estPremium), 0);
  const rawTotal = filteredLeads.reduce((a, l) => a + (l.estPremium ?? 0), 0);
  const overdue = leads.filter((l) => (followDays(l.nextFollowUpDate) ?? 1) < 0).length;
  const dueToday = leads.filter((l) => followDays(l.nextFollowUpDate) === 0).length;
  const proposalCount = leads.filter((l) => l.leadStage === "Proposal").length;

  const statusCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const l of leads) c[l.leadStatus ?? "New"] = (c[l.leadStatus ?? "New"] ?? 0) + 1;
    return c;
  }, [leads]);

  const kpis = [
    { value: leads.length, label: "Active Leads" },
    { value: dueToday + overdue, label: "Follow-ups Due Today", sub: `${overdue} overdue` },
    { value: proposalCount, label: "Proposals Pending" },
    { value: leads.filter((l) => l.leadStage === "Application Started").length, label: "Application Starts" },
    { value: exits.converted, label: "Conversions (all time)" },
    {
      value:
        exits.converted + exits.lost > 0
          ? Math.round((exits.converted / (exits.converted + exits.lost)) * 100) + "%"
          : "—",
      label: "Conversion Rate",
    },
  ];

  const onAdvance = (lead: Client, preset: AdvanceLeadPreset) =>
    setAdvance({ lead: target(lead), preset });

  const tabs: { id: TabId; label: string; icon: ReactNode; count?: number; group: string }[] = [
    { id: "board", label: "Lead board", icon: <I.grid size={15} />, count: filteredLeads.length, group: "Leads" },
    { id: "list", label: "List", icon: <List size={15} />, group: "Leads" },
    { id: "forecast", label: "Forecast", icon: <I.chart size={15} />, group: "Leads" },
    { id: "proposals", label: "Proposal tracking", icon: <I.fileText size={15} />, count: proposalCount, group: "Follow-through" },
    { id: "followups", label: "Follow-up queue", icon: <I.phone size={15} />, count: Math.min(6, leads.filter((l) => l.nextFollowUpDate).length), group: "Follow-through" },
    { id: "products", label: "Product interest", icon: <I.shield size={15} />, group: "Follow-through" },
  ];

  /** Roving focus: arrows move and select, Home/End jump to the ends. */
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === tab);
    const next =
      e.key === "Home" ? 0
      : e.key === "End" ? tabs.length - 1
      : (i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) + tabs.length) % tabs.length;
    setTab(tabs[next].id);
    e.currentTarget.closest("[role=tablist]")?.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
  };

  const panelCard = (body: ReactNode) => (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{body}</div>
    </section>
  );
  const tabBody =
    tab === "board" ? (
      <LeadBoard
        leads={leads}
        filteredLeads={filteredLeads}
        statusCounts={statusCounts}
        weightedTotal={weightedTotal}
        userNames={userNames}
        onAdvance={onAdvance}
        onMarkReceived={proposals.markReceived}
      />
    ) : tab === "list" ? (
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <ListView
          leads={leads}
          filteredLeads={filteredLeads}
          userNames={userNames}
          renderedAt={renderedAt}
          ownerF={ownerF}
          setOwnerF={setOwnerF}
          drillStage={drillStage}
          drillMonth={drillMonth}
          onClearDrill={() => {
            setDrillStage(null);
            setDrillMonth(null);
          }}
          onAdvance={onAdvance}
        />
      </div>
    ) : tab === "forecast" ? (
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <ForecastView
          filteredLeads={filteredLeads}
          weightedTotal={weightedTotal}
          rawTotal={rawTotal}
          onDrillStage={(stage) => {
            setDrillStage(stage);
            setDrillMonth(null);
            setTab("list");
          }}
          onDrillMonth={(bucket) => {
            setDrillMonth(bucket);
            setDrillStage(null);
            setTab("list");
          }}
        />
      </div>
    ) : tab === "proposals" ? (
      panelCard(<ProposalTracking leads={leads} onMarkReceived={proposals.markReceived} onMarkSent={proposals.markSent} onGenerate={proposals.generate} />)
    ) : tab === "followups" ? (
      panelCard(<FollowUpQueue leads={leads} userNames={userNames} onOpen={(id) => openContact(id, "prospects")} />)
    ) : (
      panelCard(<ProductInterest leads={leads} />)
    );

  return (
    <div className="viewport-page flex h-full min-h-0 flex-col gap-3">
      {/* Header */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="flex items-center gap-[11px] text-[21px] font-bold tracking-[-0.025em]">
          Lead Lifecycle
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-1 text-[11px] font-bold tracking-normal text-brand-hover">
            <I.users size={12} /> Pre-application
          </span>
        </h1>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ActivityDrawerButton count={activity.length} open={activityOpen} onClick={() => setActivityOpen((o) => !o)} />
          <LeadFilters
            statuses={selectedStatuses}
            products={selectedProducts}
            overdueOnly={overdueOnly}
            productOptions={productOptions}
            onToggleStatus={(status) => setSelectedStatuses((current) => toggleFilterValue(current, status))}
            onToggleProduct={(product) => setSelectedProducts((current) => toggleFilterValue(current, product))}
            onToggleOverdue={() => setOverdueOnly((current) => !current)}
            onClear={() => {
              setSelectedStatuses([]);
              setSelectedProducts([]);
              setOverdueOnly(false);
            }}
          />
          {/* Request/Generate Proposal and Log Call intentionally not here: all three need a lead
              first, and are already pre-scoped on that lead's own Contact Profile
              (docs/development-alignment.md). */}
          <Btn variant="primary" onClick={() => overlays.openPageModal("new-lead")}>
            <I.plus size={16} /> New Lead
          </Btn>
        </div>
      </div>

      {/* KPIs: one ribbon, so the content keeps the height */}
      <dl className="grid shrink-0 grid-cols-6 overflow-hidden rounded-lg border border-border bg-card shadow-sm max-[1200px]:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.label} className="border-l border-border-soft px-4 py-2 first:border-l-0 max-[1200px]:[&:nth-child(4)]:border-l-0">
            <dt className="truncate text-[11.5px] font-[550] text-muted-foreground">{k.label}</dt>
            <dd className="mt-0.5 flex items-baseline gap-2 text-[18px] font-[760] leading-tight tabular-nums">
              {k.value}
              {k.sub && <span className="text-[11px] font-bold text-amber">{k.sub}</span>}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex min-h-0 flex-1 gap-3 max-[900px]:flex-col">
        {/* Tab rail: grouped like the sidebar; a scrolling row on small screens */}
        <div
          role="tablist"
          aria-label="Lead Lifecycle views"
          aria-orientation="vertical"
          className="flex w-[212px] shrink-0 flex-col gap-0.5 overflow-y-auto rounded-lg border border-border bg-card p-2 shadow-sm max-[900px]:w-auto max-[900px]:flex-row max-[900px]:overflow-x-auto"
        >
          {tabs.map((t, i) => (
            <span key={t.id} className="contents">
              {(i === 0 || tabs[i - 1].group !== t.group) && (
                <span aria-hidden="true" className={cn("px-2.5 pb-1 text-[11px] font-bold uppercase tracking-[0.05em] text-subtle max-[900px]:hidden", i === 0 ? "pt-1" : "pt-3")}>
                  {t.group}
                </span>
              )}
              <button
                type="button"
                role="tab"
                id={`lead-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls="lead-tabpanel"
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => setTab(t.id)}
                onKeyDown={onTabKey}
                className={cn(
                  "flex min-h-[37px] shrink-0 items-center gap-2.5 whitespace-nowrap rounded-[7px] px-2.5 text-left text-[13.5px] font-[550] transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/20",
                  tab === t.id ? "bg-brand-soft text-brand-hover" : "text-muted-foreground hover:bg-hover hover:text-foreground",
                )}
              >
                <span className={tab === t.id ? "text-brand" : undefined}>{t.icon}</span>
                <span className="min-w-0 flex-1 truncate">{t.label}</span>
                {t.count !== undefined && (
                  <span className={cn("rounded-full px-1.5 text-[11px] font-bold tabular-nums", tab === t.id ? "bg-card text-brand-hover" : "bg-surface-3 text-muted-foreground")}>
                    {t.count}
                  </span>
                )}
              </button>
            </span>
          ))}
        </div>
        <div id="lead-tabpanel" role="tabpanel" aria-labelledby={`lead-tab-${tab}`} className="flex min-h-0 min-w-0 flex-1 flex-col">
          {tabBody}
        </div>
      </div>

      {activityOpen && (
        <ActivityDrawer title="Recent lead activity" onClose={() => setActivityOpen(false)}>
          <LeadActivityFeed activity={activity} />
        </ActivityDrawer>
      )}
      {advance && (
        <AdvanceLeadModal
          lead={advance.lead}
          preset={advance.preset}
          onClose={() => setAdvance(null)}
        />
      )}
    </div>
  );
}
