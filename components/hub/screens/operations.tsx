"use client";

import { Popover } from "@base-ui/react/popover";
import { Tooltip } from "@base-ui/react/tooltip";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { backfillPolicyRenewalsAction, markRenewalLapsedAction, markRenewalNoticeSentAction } from "@/app/(app)/renewals/actions";
import type { Application } from "@/lib/repositories/applications";
import type { Claim } from "@/lib/repositories/claims";
import type { Policy } from "@/lib/repositories/policies";
import type { Renewal } from "@/lib/repositories/renewals";
import type { TravelDraft } from "@/lib/queries/travel-drafts";
import type { TravelRequest } from "@/lib/repositories/travel";
import { money, moneyTotals, peso, pesoShort } from "@/lib/format";
import { isSelectProduct, planLimitDescription } from "@/lib/products/select-variant";
import {
  canMarkLapsed,
  isNoticeMissing,
  isRealCalendarDate,
  manilaTodayIso,
  matchesRenewalDueFilter,
  renewalDueFilterProblem,
  type RenewalDueFilter,
  type RenewalQueueRow,
} from "@/lib/renewals/lifecycle";
import { cn } from "@/lib/utils";
import { I } from "../icons";
import { useRecordNav } from "../nav";
import { usePersona } from "../persona";
import { useOverlays } from "../overlays/overlay-provider";
import { RenewalNoticeReceivedModal } from "../overlays/renewal-notice-received";
import { RenewalMarkRenewedModal } from "../overlays/renewal-mark-renewed";
import { Avatar, Btn, DueCell, StatusBadge } from "../primitives";
import { ClientCell, Row, Td } from "../table";
import { ListScreen } from "./list-screen";

/**
 * Wired operations list screens:
 * Applications, Policies, Renewals, Claims, Travel over real repository rows.
 * Row click opens the contact; primary actions open the page-modal drawers.
 */

const daysUntil = (iso: string | null): number | null => {
  if (!iso) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso + "T00:00:00").getTime() - today.getTime()) / 86_400_000);
};

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) : "—";

/** Clickable Group Account chip (group cross-link). */
function GroupChip({ id, name }: { id: string | null; name: string }) {
  const { openGroup } = useRecordNav();
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        if (id) openGroup(id);
      }}
      title={`Open group account — ${name}`}
      className="inline-flex h-[21px] max-w-[150px] items-center gap-1 truncate rounded-full border border-blue-border bg-blue-soft px-2 text-[11px] font-[650] text-blue transition-opacity hover:opacity-80"
    >
      <I.building size={11} className="shrink-0" /> <span className="truncate">{name}</span>
    </button>
  );
}

/* ------------------------------- Applications ------------------------------ */
type CompletenessState = "Complete" | "In review" | "Missing" | "Not initialized" | "Draft";

const COMPLETENESS_TEXT: Record<CompletenessState, string> = {
  Complete: "text-green",
  "In review": "text-blue",
  Missing: "text-red",
  "Not initialized": "text-subtle",
  Draft: "text-amber",
};
const REQ_RING_RADIUS = 8;
const REQ_RING_LENGTH = 2 * Math.PI * REQ_RING_RADIUS;

function applicationCompleteness(application: Application) {
  const progress = application.requirementProgress;
  if (!progress.initialized) {
    const state: CompletenessState = application.status === "Lead" ? "Draft" : "Not initialized";
    return { state, label: state, countLabel: null, sort: state === "Draft" ? -2 : -1 };
  }

  const complete = progress.required === 0 || progress.verified === progress.required;
  const state: CompletenessState = complete
    ? "Complete"
    : progress.pending > 0 || progress.incomplete > 0
      ? "Missing"
      : "In review";
  const countLabel = progress.required === 0
    ? "No required items"
    : `${progress.verified}/${progress.required} complete`;
  const sort = progress.required === 0 ? 100 : (progress.verified / progress.required) * 100;
  return { state, label: `${countLabel} · ${state}`, countLabel, sort };
}

export function ApplicationsLive({ rows }: { rows: Application[] }) {
  const overlays = useOverlays();
  const { openContact, prefetchContact } = useRecordNav();
  const viewRows = rows.map((application) => {
    const completeness = applicationCompleteness(application);
    return {
      ...application,
      completenessState: completeness.state,
      completenessLabel: completeness.label,
      completenessCountLabel: completeness.countLabel,
      completenessSort: completeness.sort,
      _filter: application.status,
      _filter2: completeness.state,
    };
  });
  const awaiting = rows.filter((a) => a.status === "Awaiting Payment").length;
  const missing = viewRows.filter((a) => a.completenessState === "Missing").length;
  // Drafts stay on the register — they're upcoming work Eman needs to see — but they are not
  // applications in progress: nothing has been submitted, and the contact is still a Lead
  // (../docs/lead-stage-status-example.md Step 6). Counted on their own so neither number lies.
  const drafts = rows.filter((a) => a.status === "Lead").length;
  const inProgress = rows.length - drafts;

  const completenessBadge = (a: (typeof viewRows)[number]) => (
    <div className="flex items-center gap-2">
      {a.completenessCountLabel && <span className="whitespace-nowrap font-mono text-[12px] font-semibold tabular-nums">{a.completenessCountLabel}</span>}
      <StatusBadge status={a.completenessState} />
    </div>
  );

  // Submitted applications open their requirements; a saved wizard draft resumes. Both sit next to
  // the client, on the completeness they act on, so no one scrolls sideways to reach them.
  const requirementsCell = (a: (typeof viewRows)[number]) => {
    const draft = a.status === "Lead";
    const resumable = draft && !!a.wizardState && typeof a.wizardState === "object" && !Array.isArray(a.wizardState);
    if (draft && !resumable) return completenessBadge(a);
    const open = (event: React.MouseEvent) => {
      event.stopPropagation();
      if (draft) overlays.openWizard({ draftApplicationId: a.id });
      else overlays.openApplicationRequirements(a.id);
    };
    const p = a.requirementProgress;
    if (draft || !p.initialized || p.required === 0) {
      return (
        <button type="button" onClick={open} aria-label={draft ? "Continue draft application" : `Requirements: ${a.completenessCountLabel ?? a.completenessState}`} title={draft ? "Continue application" : "Requirements"} className="group/req inline-flex items-center gap-2 rounded-md border border-border-strong bg-card px-2 py-1 text-left hover:border-brand hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25">
          {draft ? <span className="whitespace-nowrap text-[12px] font-semibold text-brand-hover">Continue draft</span> : completenessBadge(a)}
          <I.chevRight size={13} className="shrink-0 text-subtle group-hover/req:text-brand-hover" aria-hidden="true" />
        </button>
      );
    }
    const fraction = p.verified / p.required;
    return (
      <button type="button" onClick={open} aria-label={`Requirements: ${p.verified} of ${p.required} verified, ${a.completenessState}`} title="Requirements" className="group/req inline-flex items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25">
        <svg viewBox="0 0 20 20" className="size-5 shrink-0 -rotate-90" aria-hidden="true">
          <circle cx="10" cy="10" r={REQ_RING_RADIUS} fill="none" stroke="var(--border-strong)" strokeWidth={2.5} />
          {fraction > 0 && <circle cx="10" cy="10" r={REQ_RING_RADIUS} fill="none" stroke={fraction === 1 ? "var(--green)" : "var(--brand)"} strokeWidth={2.5} strokeLinecap="round" strokeDasharray={`${fraction * REQ_RING_LENGTH} ${REQ_RING_LENGTH}`} />}
        </svg>
        <span className="leading-tight">
          <span className="block whitespace-nowrap text-[12px] font-semibold tabular-nums">{p.verified} of {p.required} verified</span>
          <span className={cn("block text-[11px] font-bold", COMPLETENESS_TEXT[a.completenessState])}>{a.completenessState}</span>
        </span>
      </button>
    );
  };

  return (
    <ListScreen
      title="Applications"
      sub={`${inProgress} application${inProgress === 1 ? "" : "s"} in progress${drafts ? ` · ${drafts} draft${drafts === 1 ? "" : "s"}` : ""} · ${awaiting} awaiting payment`}
      icon={I.fileText}
      primaryAction="New application"
      onPrimary={() => overlays.openWizard()}
      stats={[
        { val: inProgress, label: "In progress" },
        { val: awaiting, label: "Awaiting payment", color: "var(--amber)" },
        { val: missing, label: "Missing requirements", color: "var(--red)" },
        { val: rows.filter((a) => a.status === "Under Review").length, label: "Under review", color: "var(--blue)" },
      ]}
      filters={["Awaiting Payment", "Missing Requirements", "Under Review", "Approved"]}
      filters2={["Complete", "In review", "Missing", "Not initialized", "Draft"]}
      filters2Label="Completeness"
      rows={viewRows}
      defaultSort={{ key: "createdAt", dir: "desc" }}
      emptyText="No applications yet — start one with the wizard."
      columns={[
        { k: "referenceNo", label: "Application" },
        { k: "clientName", label: "Client" },
        { k: "completenessLabel", sortKey: "completenessSort", label: "Requirements" },
        { k: "status", label: "Status" },
        { k: "productName", label: "Product" },
        { k: "medicalReviewStatus", label: "Medical review" },
        { k: "applicationType", label: "Type" },
        { k: "dateStarted", label: "Started" },
      ]}
      renderRow={(a) => (
        <Row key={a.id} onClick={() => openContact(a.clientId)} onMouseEnter={() => prefetchContact(a.clientId)}>
          <Td><span className="font-mono text-[12px] text-muted-foreground">{a.referenceNo ?? "—"}</span></Td>
          <Td><ClientCell name={a.clientName ?? "—"} sub={a.productName ?? undefined} /></Td>
          <Td>{requirementsCell(a)}</Td>
          <Td><StatusBadge status={a.status} /></Td>
          <Td className="text-muted-foreground">{a.productName ?? "—"}</Td>
          <Td>
            <span className={a.medicalReviewStatus === "Pending" ? "font-semibold text-amber" : a.medicalReviewStatus === "Cleared" ? "font-semibold text-green" : "text-muted-foreground"}>{a.medicalReviewStatus}</span>
            {a.medicalReviewStatus === "Pending" && <div className="mt-1 text-[11px] text-muted-foreground">Staff clearance needed before submission</div>}
          </Td>
          <Td className="text-muted-foreground">{a.applicationType}</Td>
          <Td className="text-muted-foreground">{fmtDate(a.dateStarted)}</Td>
        </Row>
      )}
    />
  );
}

/* --------------------------------- Policies -------------------------------- */
export function PoliciesLive({ rows }: { rows: Policy[] }) {
  const overlays = useOverlays();
  const { openContact, prefetchContact } = useRecordNav();
  const groupNames = [...new Set(rows.map((p) => p.groupName).filter(Boolean))] as string[];
  const lapsing = rows.filter((p) => {
    const d = daysUntil(p.expiryDate);
    return p.status === "Active" && d != null && d <= 30;
  }).length;
  const premiumByCurrency = new Map<string, number>();
  for (const p of rows) {
    const currency = p.currency ?? "PHP";
    premiumByCurrency.set(currency, (premiumByCurrency.get(currency) ?? 0) + (p.premiumAmount ?? 0));
  }

  return (
    <ListScreen
      title="Policies"
      sub={`${rows.length} policies under management`}
      icon={I.shield}
      primaryAction="Log policy copy"
      onPrimary={() => overlays.openPageModal("issue-policy")}
      stats={[
        { val: rows.filter((p) => p.status === "Active").length, label: "Active policies" },
        { val: rows.filter((p) => p.paymentMode === "Annual").length, label: "Annual mode" },
        { val: lapsing, label: "Lapsing soon", color: "var(--red)" },
        { val: moneyTotals(premiumByCurrency), label: "Premium under management", color: "var(--brand)" },
      ]}
      filters={["Active", "Pending", "Expired", "Lapsed"]}
      filters2={[...groupNames, "Individual"]}
      filters2Label="Group"
      rows={rows.map((p) => ({ ...p, _filter: p.status, _filter2: p.groupName ?? "Individual" }))}
      defaultSort={{ key: "createdAt", dir: "desc" }}
      emptyText="No policies yet."
      columns={[
        { k: "referenceNo", label: "Policy no." },
        { k: "clientName", label: "Client" },
        { k: "productName", label: "Product" },
        { k: "premiumAmount", label: "Premium", num: true },
        { k: "policyNumber", label: "PC number" },
        { k: "effectiveDate", label: "Effective" },
        { k: "status", label: "Status" },
      ]}
      renderRow={(p) => {
        const d = daysUntil(p.expiryDate);
        const isLapsing = p.status === "Active" && d != null && d <= 30;
        return (
          <Row key={p.id} onClick={() => openContact(p.clientId)} onMouseEnter={() => prefetchContact(p.clientId)}>
            <Td><span className="font-mono text-[12px] text-muted-foreground">{p.referenceNo ?? "—"}</span></Td>
            <Td>
              <div className="flex items-center gap-2">
                <ClientCell name={p.clientName ?? "—"} sub={p.planName ?? undefined} />
                {p.groupName && <GroupChip id={p.groupId} name={p.groupName} />}
              </div>
            </Td>
            <Td className="text-muted-foreground">
              {p.productName ?? "—"}
              {isSelectProduct(p.productName) && <div className="mt-1 text-[11px]">
                <div>{p.planFamily ?? "Not recorded"}</div>
                <div>{planLimitDescription(p)}</div>
              </div>}
            </Td>
            <Td className="text-right font-mono font-semibold tabular-nums">
              {p.premiumAmount != null ? money(p.premiumAmount, p.currency) : "—"}
            </Td>
            <Td className="text-muted-foreground">{p.policyNumber ?? "—"}</Td>
            <Td className="text-muted-foreground">{fmtDate(p.effectiveDate)}</Td>
            <Td><StatusBadge status={isLapsing ? "Lapsed" : p.status} /></Td>
          </Row>
        );
      }}
    />
  );
}

/* --------------------------------- Renewals -------------------------------- */
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function RenewalsLive({ rows, noticeRequestOffsetDays, canSyncPolicies }: {
  rows: RenewalQueueRow[];
  /** Settings "Carrier notice request" day offset from the due date; null when the rule is absent. */
  noticeRequestOffsetDays: number | null;
  canSyncPolicies: boolean;
}) {
  const router = useRouter();
  const overlays = useOverlays();
  const { openContact, prefetchContact } = useRecordNav();
  const persona = usePersona();
  // Real admin AND previewing as admin: the persona only narrows (same rule as Settings).
  const showSync = canSyncPolicies && persona.role === "admin";
  const [, startTransition] = useTransition();
  const [syncPending, startSyncTransition] = useTransition();
  const [receiptRenewal, setReceiptRenewal] = useState<Renewal | null>(null);
  const [renewedRenewal, setRenewedRenewal] = useState<Renewal | null>(null);
  const [lapsingId, setLapsingId] = useState<string | null>(null);
  // Due-date filter: separate state per mode so switching modes keeps each mode's inputs.
  const [dueMode, setDueMode] = useState<RenewalDueFilter["mode"]>("any");
  const [dueMonth, setDueMonth] = useState(() => Number(manilaTodayIso().slice(5, 7)));
  const [dueYear, setDueYear] = useState(() => Number(manilaTodayIso().slice(0, 4)));
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const todayIso = manilaTodayIso();
  const noticeMissing = (r: RenewalQueueRow) => isNoticeMissing(r, todayIso, noticeRequestOffsetDays);
  const dueFilter: RenewalDueFilter =
    dueMode === "month" ? { mode: "month", year: dueYear, month: dueMonth }
    : dueMode === "range" ? { mode: "range", from: dueFrom, to: dueTo }
    : { mode: "any" };
  const dueProblem = renewalDueFilterProblem(dueFilter);
  // Years that actually occur in the loaded queue, plus the current (and selected) year.
  const dueYears = [
    ...new Set([
      Number(todayIso.slice(0, 4)),
      dueYear,
      ...rows.flatMap((r) => (r.renewalDueDate && isRealCalendarDate(r.renewalDueDate) ? [Number(r.renewalDueDate.slice(0, 4))] : [])),
    ]),
  ].sort((a, b) => a - b);
  const clearDueFilter = () => {
    setDueMode("any");
    setDueMonth(Number(todayIso.slice(5, 7)));
    setDueYear(Number(todayIso.slice(0, 4)));
    setDueFrom("");
    setDueTo("");
  };
  const dueErrorId = "renewal-due-filter-error";
  const describedBy = dueProblem ? dueErrorId : undefined;
  const fromInvalid = dueProblem === "Enter a valid From date." || dueProblem === "From must be on or before To.";
  const toInvalid = dueProblem === "Enter a valid To date." || dueProblem === "From must be on or before To.";

  const syncPolicies = () => startSyncTransition(async () => {
    const result = await backfillPolicyRenewalsAction();
    if (!result.ok) return overlays.toast("Couldn't sync policy renewals", result.error);
    const { created, refreshed, unchanged, skipped } = result.data;
    overlays.toast("Policy renewals synced", `${created} created · ${refreshed} refreshed · ${unchanged} unchanged · ${skipped} skipped`);
    router.refresh();
  });

  const due30 = rows.filter((r) => {
    const d = daysUntil(r.renewalDueDate);
    return r.status !== "Paid" && r.status !== "Renewed" && r.status !== "Lapsed" && d != null && d >= 0 && d <= 30;
  }).length;
  const overdue = rows.filter((r) => canMarkLapsed(r, todayIso)).length;

  // Email acceptance never advances the renewal lifecycle; staff mark the notice sent explicitly.
  const sendNotice = (r: Renewal) =>
    overlays.openEngage("Send Renewal Notice", {
      clientId: r.clientId,
      name: r.clientName ?? "Client",
      email: r.clientEmail,
      premium: r.premiumAmount,
      product: r.policyRef,
      record: { kind: "renewal", id: r.id },
    });
  const markNoticeSent = (r: Renewal) =>
    startTransition(async () => {
      const res = await markRenewalNoticeSentAction(r.id);
      if (!res.ok) return overlays.toast("Couldn’t mark notice sent", res.error);
      overlays.toast("Renewal notice marked sent", `${r.clientName ?? "Client"} — ${r.policyRef ?? "policy"}`);
      router.refresh();
    });

  const markLapsed = async (r: Renewal) => {
    if (lapsingId) return;
    const label = `${r.clientName ?? "Client"} · ${r.policyNumber ?? r.policyRef ?? "Policy"}`;
    const ok = await overlays.confirm({
      kind: "warn",
      title: "Mark renewal lapsed?",
      confirmLabel: "Mark lapsed",
      message: `${label}. This closes the overdue renewal and dismisses pending renewal drafts. It does not cancel the policy or change recorded payments.`,
    });
    if (!ok) return;
    setLapsingId(r.id);
    try {
      const res = await markRenewalLapsedAction(r.id, r.updatedAt);
      if (!res.ok) return overlays.toast("Couldn’t mark renewal lapsed", res.error);
      overlays.toast("Renewal marked lapsed", label);
      router.refresh();
    } catch {
      overlays.toast("Couldn’t mark renewal lapsed", "Check your connection and try again.");
    } finally {
      setLapsingId(null);
    }
  };

  // Renewal date filter: one toolbar chip naming the current choice; mode, inputs and Clear open in a popover.
  const ctrl = "h-8 rounded-md border border-border-strong bg-card px-2 text-[12.5px] font-semibold text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25 aria-[invalid=true]:border-red";
  const fmtShort = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
  const dueSummary = dueMode === "month" ? `${MONTH_NAMES[dueMonth - 1].slice(0, 3)} ${dueYear}`
    : dueMode === "range" && (dueFrom || dueTo) ? `${dueFrom ? fmtShort(dueFrom) : "…"} – ${dueTo ? fmtShort(dueTo) : "…"}`
      : "Any date";
  const monthInputs = (
    <>
      <select aria-label="Renewal month" className={ctrl} value={dueMonth} aria-invalid={dueProblem ? true : undefined} aria-describedby={describedBy} onChange={(e) => setDueMonth(Number(e.target.value))}>
        {MONTH_NAMES.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
      </select>
      <select aria-label="Renewal year" className={ctrl} value={dueYear} aria-invalid={dueProblem ? true : undefined} aria-describedby={describedBy} onChange={(e) => setDueYear(Number(e.target.value))}>
        {dueYears.map((year) => <option key={year} value={year}>{year}</option>)}
      </select>
    </>
  );
  const rangeInputs = (
    <>
      <input type="date" aria-label="Renewal date from" className={cn(ctrl, "w-[140px] font-medium")} max="9999-12-31" value={dueFrom} aria-invalid={fromInvalid ? true : undefined} aria-describedby={fromInvalid ? dueErrorId : undefined} onChange={(e) => setDueFrom(e.target.value)} />
      <span className="text-[12px] text-muted-foreground">to</span>
      <input type="date" aria-label="Renewal date to" className={cn(ctrl, "w-[140px] font-medium")} max="9999-12-31" value={dueTo} aria-invalid={toInvalid ? true : undefined} aria-describedby={toInvalid ? dueErrorId : undefined} onChange={(e) => setDueTo(e.target.value)} />
    </>
  );
  const errorText = dueProblem && <span id={dueErrorId} role="alert" className="text-[12px] font-semibold text-red">{dueProblem}</span>;
  const popoverDue = (
    <Popover.Root>
      <Popover.Trigger className={cn("inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25", dueMode !== "any" ? "border-brand bg-brand-soft text-brand-hover" : "border-border-strong bg-card text-muted-foreground hover:text-foreground", dueProblem && "border-red text-red")}>
        <I.calendar size={15} /> Renewal date{dueMode !== "any" && <span className="font-bold">: {dueSummary}</span>}
        <I.chevDown size={14} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50 outline-none">
          <Popover.Popup className="w-[320px] max-w-[calc(100vw-24px)] space-y-3 rounded-lg border border-border bg-card p-3.5 shadow-pop outline-none">
            <Popover.Title className="text-[13.5px] font-bold">Renewal date</Popover.Title>
            <div role="group" aria-label="Date filter" className="flex rounded-md border border-border bg-surface-3 p-0.5">
              {([["any", "Any"], ["month", "Month"], ["range", "Range"]] as const).map(([id, text]) => (
                <button key={id} type="button" aria-pressed={dueMode === id} onClick={() => setDueMode(id)} className={cn("flex-1 rounded-[5px] py-1 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30", dueMode === id ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground")}>{text}</button>
              ))}
            </div>
            {dueMode === "month" && <div className="flex gap-2">{monthInputs}</div>}
            {dueMode === "range" && <div className="flex flex-wrap items-center gap-2">{rangeInputs}</div>}
            {errorText}
            {dueMode !== "any" && <button type="button" onClick={clearDueFilter} className="text-[12.5px] font-semibold text-brand-hover hover:text-brand">Clear date filter</button>}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
  return (
    <>
    <ListScreen
      toolbarFilters={popoverDue}
      title="Renewals"
      sub={`${rows.length} renewals tracked · ${due30} due within 30 days`}
      icon={I.refresh}
      primaryAction="Send notices"
      onPrimary={() => overlays.openEngage("Send Renewal Notice")}
      secondaryActions={showSync ? (
        <Btn disabled={syncPending} onClick={syncPolicies}>
          <I.refresh size={15} /> {syncPending ? "Syncing…" : "Sync policies"}
        </Btn>
      ) : undefined}
      stats={[
        { val: rows.length, label: "Tracked renewals" },
        { val: due30, label: "Due in 30 days", color: "var(--amber)" },
        { val: overdue, label: "Overdue", color: "var(--red)" },
        {
          val: moneyTotals(rows.filter((r) => r.status === "Awaiting Payment").reduce((totals, r) => {
            const currency = r.currency ?? "PHP";
            return totals.set(currency, (totals.get(currency) ?? 0) + (r.premiumAmount ?? 0));
          }, new Map<string, number>())),
          label: "Awaiting payment",
          color: "var(--brand)",
        },
      ]}
      filters={["Open", "Notice missing", "Upcoming", "Notice Received", "Reminder Sent", "Awaiting Payment", "Paid", "Lapsed"]}
      // One row per policy (its current cycle); the queue opens on policies with unfinished work.
      defaultFilter="Open"
      filterMatches={(r, f) =>
        f === "Open" ? r._filter !== "Renewed" && r._filter !== "Lapsed"
        : f === "Notice missing" ? noticeMissing(r)
        : r._filter === f}
      rowMatches={(r) => matchesRenewalDueFilter(r, dueFilter)}
      rows={rows.map((r) => ({ ...r, _filter: r.status }))}
      defaultSort={{ key: "renewalDueDate", dir: "asc" }}
      emptyText="No renewals tracked yet."
      columns={[
        { k: "clientName", label: "Client" },
        { k: "policyRef", label: "Policy" },
        { k: "renewalDueDate", label: "Renewal date" },
        { k: "noticeReceivedDate", label: "Notice received" },
        { k: "status", label: "Status" },
        { k: "premiumAmount", label: "Premium", num: true },
        { k: "id", label: "" },
      ]}
      renderRow={(r) => {
        const busy = lapsingId === r.id;
        const open = r.status !== "Paid" && r.status !== "Renewed" && r.status !== "Lapsed";
        // Every action this row offers, in order; a Paid row's first entry is its completion step.
        const rowActions: { key: string; label: string; icon: typeof I.send; run: () => void; primary?: boolean; hint?: string }[] = [
          ...(r.status === "Paid" ? [{ key: "renewed", label: "Mark renewed", icon: I.refresh, run: () => setRenewedRenewal(r), primary: true }] : []),
          ...(open && !r.noticeReceivedDate ? [{ key: "receipt", label: "Mark notice received", icon: I.calendar, run: () => setReceiptRenewal(r) }] : []),
          ...(open ? [{ key: "send", label: "Send notice", icon: I.send, run: () => sendNotice(r) }] : []),
          ...(r.status === "Upcoming" || r.status === "Notice Received"
            ? [{ key: "sent", label: "Mark notice sent", icon: I.check, run: () => markNoticeSent(r), hint: "Client already has the notice" }]
            : []),
          ...(canMarkLapsed(r, todayIso)
            ? [{ key: "lapsed", label: busy ? "Marking lapsed…" : "Mark lapsed", icon: I.clock, run: () => markLapsed(r), hint: "Closes this overdue renewal" }]
            : []),
          ...(!open || r.noticeReceivedDate ? [{ key: "receipt", label: r.noticeReceivedDate ? "Edit receipt date" : "Mark notice received", icon: I.calendar, run: () => setReceiptRenewal(r) }] : []),
        ];
        const [nextAction, ...moreActions] = rowActions;
        return (
        <Row key={r.id} onClick={() => openContact(r.clientId)} onMouseEnter={() => prefetchContact(r.clientId)}>
          <Td><ClientCell name={r.clientName ?? "—"} sub={r.policyNumber ?? undefined} /></Td>
          <Td className="text-muted-foreground">{r.policyRef ?? "—"}</Td>
          <Td>
            {r.renewalDueDate ? (
              <DueCell days={daysUntil(r.renewalDueDate) ?? 0} label={fmtDate(r.renewalDueDate)} />
            ) : (
              "—"
            )}
          </Td>
          <Td>
            {noticeMissing(r) ? (
              <span className="inline-flex items-center gap-1 font-semibold text-amber">
                <I.alertTri size={13} /> Not received
              </span>
            ) : (
              fmtDate(r.noticeReceivedDate)
            )}
          </Td>
          <Td>
            <StatusBadge status={r.status} />
            {r.lastRenewedDate && (
              <div className="mt-1 text-[11.5px] tabular-nums text-subtle">Last renewed {fmtDate(r.lastRenewedDate)}</div>
            )}
          </Td>
          <Td className="text-right font-mono font-semibold tabular-nums">
            {r.premiumAmount != null ? money(r.premiumAmount, r.currency) : "—"}
          </Td>
          <Td>
            {/* One joined icon toolbar keeps the row narrow; only the completion step keeps its words. */}
            <span className="inline-flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
              {nextAction?.primary && (
                <Btn size="sm" variant="primary" disabled={busy} onClick={nextAction.run}>
                  {nextAction.label}
                </Btn>
              )}
              <Tooltip.Provider delay={200}>
                <span role="group" aria-label="Renewal actions" className="inline-flex overflow-hidden rounded-sm border border-border-strong bg-card">
                  {(nextAction?.primary ? moreActions : rowActions).map((a) => (
                    <Tooltip.Root key={a.key}>
                      <Tooltip.Trigger
                        render={<button type="button" disabled={busy} />}
                        aria-label={a.label}
                        onClick={a.run}
                        className="grid size-[30px] place-items-center text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:opacity-50 [&+&]:border-l [&+&]:border-border-strong"
                      >
                        <a.icon size={15} />
                      </Tooltip.Trigger>
                      <Tooltip.Portal>
                        <Tooltip.Positioner side="top" sideOffset={6} className="z-50">
                          <Tooltip.Popup className="max-w-[220px] rounded-md border border-border bg-card px-2.5 py-1.5 text-[12px] leading-snug shadow-pop transition-opacity duration-100 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0">
                            <span className="block font-semibold text-foreground">{a.label}</span>
                            {a.hint && <span className="block text-muted-foreground">{a.hint}</span>}
                          </Tooltip.Popup>
                        </Tooltip.Positioner>
                      </Tooltip.Portal>
                    </Tooltip.Root>
                  ))}
                </span>
              </Tooltip.Provider>
            </span>
          </Td>
        </Row>
        );
      }}
    />
    {receiptRenewal && <RenewalNoticeReceivedModal renewal={receiptRenewal} onClose={() => setReceiptRenewal(null)} />}
    {renewedRenewal && <RenewalMarkRenewedModal renewal={renewedRenewal} onClose={() => setRenewedRenewal(null)} />}
    </>
  );
}

/* ---------------------------------- Claims --------------------------------- */
export function ClaimsLive({ rows }: { rows: Claim[] }) {
  const overlays = useOverlays();
  const { openContact, prefetchContact } = useRecordNav();
  const groupNames = [...new Set(rows.map((c) => c.groupName).filter(Boolean))] as string[];
  const awaitingDocs = rows.filter((c) => c.status === "Documents Pending").length;
  const open = rows.filter((c) => !["Closed", "Rejected", "Credited"].includes(c.status)).length;

  return (
    <ListScreen
      title="Claims"
      sub={`${open} open claims · ${awaitingDocs} awaiting documents`}
      icon={I.clipboard}
      primaryAction="File claim"
      onPrimary={() => overlays.openPageModal("file-claim")}
      stats={[
        { val: open, label: "Open claims" },
        { val: awaitingDocs, label: "Awaiting documents", color: "var(--red)" },
        { val: rows.filter((c) => c.status === "Pending Review").length, label: "Under review", color: "var(--blue)" },
        { val: pesoShort(rows.reduce((a, c) => a + (c.amountClaimed ?? 0), 0)), label: "Total claimed", color: "var(--brand)" },
      ]}
      filters={["Documents Pending", "Submitted", "Pending Review", "Approved", "Closed"]}
      filters2={[...groupNames, "Individual"]}
      filters2Label="Group"
      rows={rows.map((c) => ({ ...c, _filter: c.status, _filter2: c.groupName ?? "Individual" }))}
      defaultSort={{ key: "updatedAt", dir: "desc" }}
      emptyText="No claims yet."
      columns={[
        { k: "referenceNo", label: "Claim" },
        { k: "clientName", label: "Claimant" },
        { k: "policyRef", label: "Policy" },
        { k: "status", label: "Status" },
        { k: "amountClaimed", label: "Amount", num: true },
        { k: "incidentDate", label: "Incident" },
        { k: "id", label: "" },
      ]}
      renderRow={(c) => (
        <Row key={c.id} onClick={() => openContact(c.clientId)} onMouseEnter={() => prefetchContact(c.clientId)}>
          <Td><span className="font-mono text-[12px] text-muted-foreground">{c.referenceNo ?? "—"}</span></Td>
          <Td>
            <div className="flex items-center gap-2">
              <ClientCell name={c.clientName ?? "—"} sub={
                  [
                    c.claimType,
                    c.submissionMode,
                    c.documentsReceivedDate ? `received ${fmtDate(c.documentsReceivedDate)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || undefined
                }
              />
              {c.groupName && <GroupChip id={c.groupId} name={c.groupName} />}
            </div>
          </Td>
          <Td className="text-muted-foreground">{c.policyRef ?? "—"}</Td>
          <Td><StatusBadge status={c.status} /></Td>
          <Td className="text-right font-mono font-semibold tabular-nums">
            {c.amountClaimed != null ? peso(c.amountClaimed) : "—"}
          </Td>
          <Td className="text-muted-foreground">{fmtDate(c.incidentDate)}</Td>
          <Td>
            <Btn
              size="sm"
              onClick={(event) => {
                event.stopPropagation();
                overlays.openClaimRequirements(c.id);
              }}
            >
              Requirements
            </Btn>
          </Td>
        </Row>
      )}
    />
  );
}

/* ---------------------------------- Travel --------------------------------- */
type TravelListRow = {
  kind: "request" | "draft";
  id: string;
  referenceNo: string | null;
  clientName: string | null;
  destination: string | null;
  departureDate: string | null;
  returnDate: string | null;
  /** Dated rows first under the default ascending sort; undated drafts last. */
  departureSort: string;
  status: string;
  quotedPremium: number | null;
  /** How the portal was paid (requests only; drafts have none). */
  paymentMethod?: string | null;
  savedAt: string | null;
  _filter: string;
};

export function TravelLive({ rows, drafts }: { rows: TravelRequest[]; drafts: TravelDraft[] }) {
  const overlays = useOverlays();
  const awaiting = rows.filter((t) => t.status === "Awaiting Payment").length;
  // Unfinished quotes (saved drafts) sit alongside the requests so Eman sees work in progress.
  const listRows: TravelListRow[] = [
    ...rows.map((t) => ({
      kind: "request" as const,
      id: t.id,
      referenceNo: t.referenceNo,
      clientName: t.clientName,
      destination: t.destination,
      departureDate: t.departureDate,
      returnDate: t.returnDate,
      departureSort: t.departureDate ?? "9999-12-31",
      status: t.status,
      quotedPremium: t.quotedPremium,
      paymentMethod: t.portalPaymentMethod,
      savedAt: null,
      _filter: t.status,
    })),
    ...drafts.map((d) => ({
      kind: "draft" as const,
      id: d.id,
      referenceNo: d.referenceNo,
      clientName: d.clientName,
      destination: d.destination,
      departureDate: d.departureDate,
      returnDate: d.returnDate,
      departureSort: d.departureDate ?? "9999-12-31",
      status: "Unfinished",
      quotedPremium: d.quotedPremium,
      savedAt: d.updatedAt,
      _filter: "Unfinished",
    })),
  ];

  return (
    <ListScreen
      title="Travel Insurance"
      sub={`${rows.length} open travel requests · ${awaiting} awaiting payment · ${drafts.length} unfinished`}
      icon={I.plane}
      primaryAction="New travel quote"
      onPrimary={() => overlays.openPageModal("new-travel-quote")}
      stats={[
        { val: rows.length, label: "Open requests" },
        { val: drafts.length, label: "Unfinished quotes", color: "var(--slate)" },
        { val: awaiting, label: "Awaiting payment", color: "var(--amber)" },
        { val: rows.filter((t) => t.status === "Policy Issued").length, label: "Policies issued", color: "var(--brand)" },
        { val: pesoShort(rows.filter((t) => t.status === "Awaiting Payment").reduce((a, t) => a + (t.quotedPremium ?? 0), 0)), label: "Awaiting payment ₱", color: "var(--brand)" },
      ]}
      filters={["Unfinished", "Awaiting Payment", "Under Review", "Policy Issued"]}
      rows={listRows}
      defaultSort={{ key: "departureSort", dir: "asc" }}
      emptyText="No travel requests yet."
      columns={[
        { k: "referenceNo", label: "Travel no." },
        { k: "clientName", label: "Client" },
        { k: "destination", label: "Destination" },
        { k: "departureSort", label: "Travel dates" },
        { k: "status", label: "Status" },
        { k: "quotedPremium", label: "Premium", num: true },
      ]}
      renderRow={(t) => (
        <Row
          key={`${t.kind}-${t.id}`}
          onClick={() =>
            t.kind === "draft" ? overlays.openWizard({ draftApplicationId: t.id }) : overlays.openTravelWorkflow(t.id)
          }
        >
          <Td>
            <span className="font-mono text-[12px] text-muted-foreground">{t.referenceNo ?? "—"}</span>
            {t.kind === "draft" && (
              <span className="ml-1.5 rounded border border-border-strong px-1 py-px text-[11px] font-semibold uppercase tracking-wide text-subtle">
                Draft
              </span>
            )}
          </Td>
          <Td>
            <div className="flex items-center gap-2.5">
              <Avatar name={t.clientName ?? "—"} size={28} />
              <span className="text-[13px] font-semibold">{t.clientName ?? "—"}</span>
            </div>
          </Td>
          <Td className="font-[550]">{t.destination ?? "—"}</Td>
          <Td className="text-muted-foreground">
            {t.kind === "draft" && (!t.departureDate || !t.returnDate) ? (
              <span className="font-semibold text-amber">Dates not set</span>
            ) : (
              <>
                {fmtDate(t.departureDate)} – {fmtDate(t.returnDate)}
              </>
            )}
          </Td>
          <Td>
            <StatusBadge status={t.status} />
            {t.savedAt && <div className="mt-0.5 text-[11px] text-subtle">saved {fmtDate(t.savedAt)}</div>}
          </Td>
          <Td className="text-right font-mono font-semibold tabular-nums">
            {t.quotedPremium != null ? peso(t.quotedPremium) : "—"}
            {t.paymentMethod && <div className="mt-0.5 font-sans text-[11px] font-normal text-subtle">{t.paymentMethod}</div>}
          </Td>
        </Row>
      )}
    />
  );
}
