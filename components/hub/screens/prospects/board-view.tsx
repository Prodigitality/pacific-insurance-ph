"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, CircleHelp, Clock, ClockAlert } from "lucide-react";

import { setProposalStatusAction } from "@/app/(app)/prospects/actions";
import type { Client } from "@/lib/repositories/clients/client.entity";
import { cn } from "@/lib/utils";
import { peso, pesoShort } from "@/lib/format";
import { I } from "../../icons";
import { followDays, LEAD_BOARD_STAGES, LEAD_STATUSES, PRODUCT_COLORS, proposalChipLabel, STAGE_META, STATUS_TONE } from "../../lead-config";
import { useRecordNav } from "../../nav";
import type { AdvanceLeadPreset } from "../../overlays/advance-lead";
import { useOverlays } from "../../overlays/overlay-provider";
import { Avatar } from "../../primitives";
import { StatusChip } from "./badges";
import type { LeadActivityRow } from "../prospects-live";

/** Proposal micro-status shortcuts shared by the board's proposal chips and Proposal tracking. */
export function useProposalActions() {
  const router = useRouter();
  const overlays = useOverlays();
  const [, startTransition] = useTransition();
  const mark = (l: Client, status: "Received" | "Sent") =>
    startTransition(async () => {
      const res = await setProposalStatusAction(l.id, status);
      if (!res.ok) overlays.toast("Couldn’t update proposal", res.error);
      else if (status === "Received") overlays.toast("Proposal received", `${l.fullName} — ready to send.`);
      else overlays.toast("Proposal sent", `${l.fullName} — proposal marked Sent.`);
      router.refresh();
    });
  return {
    markReceived: (l: Client) => mark(l, "Received"),
    markSent: (l: Client) => mark(l, "Sent"),
    generate: (l: Client) => overlays.openPageModal("generate-proposal", { clientId: l.id, clientName: l.fullName }),
  };
}

/** Status distribution as one bar; each segment names its status and count on hover or keyboard focus. */
function StatusMeter({ total, statusCounts }: { total: number; statusCounts: Record<string, number> }) {
  const shown = LEAD_STATUSES.filter((s) => statusCounts[s]);
  return (
    <ul aria-label="Status distribution" className="flex h-2.5 w-[200px] shrink-0 rounded-full bg-surface-3">
      {shown.map((s, i) => (
        <li
          key={s}
          tabIndex={0}
          className={cn("group relative h-full outline-none first:rounded-l-full last:rounded-r-full focus-visible:ring-2 focus-visible:ring-brand/40", i < shown.length - 1 && "border-r-2 border-card")}
          style={{ width: ((statusCounts[s] ?? 0) / Math.max(total, 1)) * 100 + "%", background: `var(--${STATUS_TONE[s]})` }}
        >
          <span className="sr-only">{s}: {statusCounts[s]}</span>
          <span aria-hidden="true" className="pointer-events-none invisible absolute right-0 top-[calc(100%+8px)] z-20 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-[11.5px] font-[550] text-foreground opacity-0 shadow-pop transition-opacity group-hover:visible group-hover:opacity-100 group-focus-visible:visible group-focus-visible:opacity-100">
            <span className="mr-1.5 inline-block size-2 rounded-full align-middle" style={{ background: `var(--${STATUS_TONE[s]})` }} />
            {s} <b className="ml-1 font-[650] tabular-nums">{statusCounts[s]}</b>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Follow-up as icon + day count; the full wording is the tooltip and screen-reader text. */
function FollowMark({ date }: { date: string | null }) {
  const days = followDays(date);
  const plural = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  const label =
    days == null ? "No follow-up scheduled"
    : days < 0 ? `Follow-up ${plural(-days)} overdue`
    : days === 0 ? "Follow-up due today"
    : `Follow-up in ${plural(days)}`;
  const Icon = days == null ? CircleHelp : days < 0 ? ClockAlert : days === 0 ? Clock : CalendarClock;
  const tone = days == null ? "text-faint" : days < 0 ? "text-red" : days === 0 ? "text-amber" : "text-muted-foreground";
  return (
    <span title={label} className={cn("relative inline-flex shrink-0 items-center gap-1 text-[11.5px] font-bold tabular-nums", tone)}>
      <Icon size={13} aria-hidden="true" />
      {days != null && <span aria-hidden="true">{Math.abs(days)}d</span>}
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** The kanban as the page's main surface: fills its container; each stage column scrolls on its own. */
export function LeadBoard({
  leads, filteredLeads, statusCounts, weightedTotal, userNames, onAdvance, onMarkReceived,
}: {
  leads: Client[];
  filteredLeads: Client[];
  statusCounts: Record<string, number>;
  weightedTotal: number;
  userNames: Record<string, string>;
  onAdvance: (lead: Client, preset: AdvanceLeadPreset) => void;
  onMarkReceived: (l: Client) => void;
}) {
  const overlays = useOverlays();
  const { openContact } = useRecordNav();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<string | null>(null);
  const onDrop = (stage: string) => {
    const lead = leads.find((l) => l.id === dragId);
    setDragId(null);
    setOverCol(null);
    if (!lead || lead.leadStage === stage) return;
    onAdvance(lead, { stage, status: lead.leadStatus ?? "New", label: `Dragged to ${stage}` });
  };

  /** Folded stages stay on the board as slim strips: still drop targets, still able to add a lead. */
  const [foldEmpty, setFoldEmpty] = useState(false);
  const stageItems = (stage: string) => filteredLeads.filter((l) => l.leadStage === stage);
  const emptyStages = LEAD_BOARD_STAGES.filter((s) => stageItems(s).length === 0);
  const leadCard = (l: Client) => {
    const agent = userNames[l.assignedUserId ?? ""] ?? null;
    return (
      <div key={l.id} draggable onDragStart={() => setDragId(l.id)} onClick={() => openContact(l.id, "prospects")} className="relative shrink-0 cursor-pointer overflow-hidden rounded-md border border-border bg-card shadow-xs transition-shadow hover:shadow-md">
        <div className="px-2.5 pb-2 pt-2">
          <div className="flex items-start gap-2">
            <button type="button" onClick={(e) => { e.stopPropagation(); openContact(l.id, "prospects"); }} title={l.fullName} className="block min-w-0 flex-1 truncate rounded-[4px] text-left text-[13px] font-[650] leading-[1.35] tracking-[-0.01em] hover:text-brand-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/20">
              {l.fullName}
            </button>
            <FollowMark date={l.nextFollowUpDate} />
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[11.5px] font-[550] text-muted-foreground">
            <span className="size-2 shrink-0 rounded-full" style={{ background: PRODUCT_COLORS[l.productInterest ?? ""] ?? "var(--slate)" }} aria-hidden="true" />
            <span className="truncate">{l.productInterest ?? "No product yet"}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <StatusChip status={l.leadStatus} />
            {l.leadStage === "Proposal" && l.proposalStatus && (
              <button type="button" onClick={(e) => { e.stopPropagation(); if (l.proposalStatus === "Requested") onMarkReceived(l); }} title={l.proposalStatus === "Requested" ? "Click to mark received" : "Proposal " + proposalChipLabel(l.proposalStatus, l.proposalDecision)} className={cn("inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-px text-[11px] font-bold", l.proposalDecision === "Declined" ? "border-red-border bg-red-soft text-red" : "border-violet-border bg-violet-soft text-violet")}>
                <I.clipboard size={11} /> Proposal · {proposalChipLabel(l.proposalStatus, l.proposalDecision)}
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 border-t border-border-soft bg-surface-2 px-2.5 py-1.5" title={agent ? `Assigned to ${agent}` : "Unassigned"}>
          <Avatar name={agent ?? "Unassigned"} size={20} />
          <span className="min-w-0 truncate text-[11.5px] font-semibold">{agent && <span className="sr-only">Assigned to </span>}{agent ?? "Unassigned"}</span>
        </div>
      </div>
    );
  };
  const stageColumn = (stage: string) => {
    const items = stageItems(stage);
    const val = items.reduce((a, l) => a + (l.estPremium ?? 0), 0);
    return (
      <div key={stage} className="flex min-h-0 flex-col rounded-lg bg-surface-2" onDragOver={(e) => { e.preventDefault(); setOverCol(stage); }} onDrop={() => onDrop(stage)}>
        <div className="flex shrink-0 items-center gap-1.5 px-2.5 pb-1.5 pt-2.5">
          <span className="size-2 rounded-full" style={{ background: STAGE_META[stage].color }} />
          <span className="text-[11.5px] font-bold">{stage}</span>
          <span className="text-[11px] font-bold tabular-nums text-subtle">{items.length}</span>
          <span className="ml-auto text-[11px] font-semibold tabular-nums text-faint">{val ? pesoShort(val) : ""}</span>
        </div>
        <div className={cn("flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain rounded-lg px-2 pb-2", overCol === stage && dragId != null && "outline-dashed outline-2 -outline-offset-2 outline-brand")}>
          {items.map(leadCard)}
          <button onClick={() => overlays.openPageModal("new-lead", { startingStage: stage })} className="shrink-0 rounded-md border border-dashed border-border-strong py-1.5 text-[11.5px] font-semibold text-subtle transition-colors hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-ring">
            <I.plus size={13} className="mr-1 inline -translate-y-px" /> Add lead
          </button>
        </div>
      </div>
    );
  };

  return (
    <section aria-label="Lead board" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-border-soft px-4 py-2.5">
        <h2 className="flex items-center gap-2 text-[14.5px] font-[650] tracking-[-0.01em]">
          <I.grid size={16} className="text-muted-foreground" /> Lead board
          <span className="text-[12.5px] font-semibold tabular-nums text-muted-foreground">{filteredLeads.length} of {leads.length} · {peso(weightedTotal)} weighted</span>
        </h2>
        <div className="ml-auto flex items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-muted-foreground">
            <button
              type="button"
              role="switch"
              aria-checked={!foldEmpty}
              onClick={() => setFoldEmpty((v) => !v)}
              className={cn("relative h-[18px] w-8 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/20", foldEmpty ? "bg-border-strong" : "bg-brand")}
            >
              <span className={cn("absolute top-[2px] size-[14px] rounded-full bg-card shadow-xs transition-[left]", foldEmpty ? "left-[2px]" : "left-[16px]")} />
            </button>
            Empty stages
          </label>
          <StatusMeter total={leads.length} statusCounts={statusCounts} />
        </div>
      </div>
      {filteredLeads.length === 0 && (
        <div className="mx-4 mt-3 shrink-0 rounded-md border border-border-soft bg-surface-2 px-4 py-2.5 text-[12.5px] text-subtle">
          No leads match these filters. Clear or adjust the filters to see more leads.
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden p-3">
        <div className="flex h-full gap-3" style={{ minWidth: (LEAD_BOARD_STAGES.length - (foldEmpty ? emptyStages.length : 0)) * 182 }}>
          {LEAD_BOARD_STAGES.map((stage) =>
            foldEmpty && emptyStages.includes(stage) ? (
              <div
                key={stage}
                className={cn("flex min-h-0 w-10 shrink-0 flex-col items-center gap-2 rounded-lg bg-surface-2 py-2.5", overCol === stage && dragId != null && "outline-dashed outline-2 -outline-offset-2 outline-brand")}
                onDragOver={(e) => { e.preventDefault(); setOverCol(stage); }}
                onDrop={() => onDrop(stage)}
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: STAGE_META[stage].color }} />
                <span className="text-[11px] font-bold tabular-nums text-subtle">0</span>
                <span className="min-h-0 overflow-hidden text-[11.5px] font-bold text-muted-foreground [writing-mode:vertical-rl]">{stage}</span>
                <button type="button" onClick={() => overlays.openPageModal("new-lead", { startingStage: stage })} aria-label={`Add lead to ${stage}`} title={`Add lead to ${stage}`} className="mt-auto grid size-6 shrink-0 place-items-center rounded-md text-subtle hover:bg-hover hover:text-brand focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/20">
                  <I.plus size={13} />
                </button>
              </div>
            ) : (
              <div key={stage} className="flex min-h-0 min-w-[170px] flex-1 flex-col [&>div]:flex-1">{stageColumn(stage)}</div>
            ),
          )}
        </div>
      </div>
    </section>
  );
}

export function LeadActivityFeed({ activity }: { activity: LeadActivityRow[] }) {
  if (activity.length === 0) return <p className="px-[18px] py-3 text-[12.5px] text-subtle">No lead activity yet.</p>;
  return (
    <ul>
      {activity.map((a) => (
        <li key={a.id} className="border-b border-border-soft px-[18px] py-2.5 last:border-0">
          <div className="text-[12.5px] leading-snug">{a.actorName && <b className="font-[650]">{a.actorName} </b>}{a.summary}</div>
          <div className="mt-0.5 text-[11px] text-subtle">{a.when}</div>
        </li>
      ))}
    </ul>
  );
}
