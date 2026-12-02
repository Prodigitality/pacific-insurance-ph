"use client";

import { Popover } from "@base-ui/react/popover";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useOptimistic, useState, useTransition } from "react";

import { toggleTaskAction } from "@/app/(app)/tasks/actions";
import type { DashboardStats } from "@/lib/queries/dashboard";
import type { TouchpointRow } from "@/lib/queries/relationship";
import type { Application } from "@/lib/repositories/applications/application.entity";
import type { Claim } from "@/lib/repositories/claims/claim.entity";
import type { Renewal } from "@/lib/repositories/renewals/renewal.entity";
import type { Task as RealTask } from "@/lib/repositories/tasks/task.entity";
import type { TravelRequest } from "@/lib/repositories/travel/travel-request.entity";
import { cn } from "@/lib/utils";
import { fmtDate, money, peso } from "@/lib/format";
import { ActivityDrawer, ActivityDrawerButton } from "./activity-drawer";
import type { Tone } from "./tone";
import { I, type IconName } from "./icons";
import { useOverlays } from "./overlays/overlay-provider";
import { RenewalEmailDraftModal } from "./overlays/renewal-email-draft";
import { usePersona } from "./persona";
import {
  Btn, Card, CardLink, DueCell, PageHead, StatusBadge,
  TONE_SOFT, TONE_TEXT,
} from "./primitives";
import { ClientCell, Td } from "./table";
import { QueueTable } from "./dashboard/queue-table";
import { BUCKET_LABEL, TAG_TONE, taskBucket, type TaskBucket } from "./task-buckets";
import { TaskRow } from "./task-row";
import { useRecordNav, useScreenNav } from "./nav";
import type { ScreenId } from "./shell";

/**
 * Dashboard — the owner's daily command center: alerts, KPIs, revenue widget, queues, tasks,
 * relationship touchpoints and activity all read live data.
 */

type Nav = { setScreen: (s: ScreenId) => void };

export interface DashboardQueues {
  applications: Application[];
  renewals: Renewal[];
  claims: Claim[];
  travel: TravelRequest[];
  /** Wizard drafts: Lead applications with a saved form, newest save first. */
  drafts: Application[];
}

const daysUntil = (iso: string | null): number | null => {
  if (!iso) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(iso + "T00:00:00").getTime() - today.getTime()) / 86_400_000);
};

/* ---------- At a glance: the book and what needs attention, in one card ---------- */
const ATTENTION: { id: ScreenId; tone: Tone; key: keyof DashboardStats["alerts"]; label: string }[] = [
  { id: "renewals", tone: "amber", key: "renewalsDue30", label: "Renewals due in 30 days" },
  { id: "claims", tone: "red", key: "claimsAwaitingDocs", label: "Claims awaiting documents" },
  { id: "travel", tone: "blue", key: "travelAwaitingPayment", label: "Travel awaiting payment" },
  { id: "applications", tone: "violet", key: "appsMissingRequirements", label: "Applications missing requirements" },
];
const BOOK: { id: ScreenId; key: keyof DashboardStats["kpis"]; label: string }[] = [
  { id: "clients", key: "activeClients", label: "Active clients" },
  { id: "policies", key: "activePolicies", label: "Active policies" },
  { id: "applications", key: "applicationsInProgress", label: "Applications in progress" },
  { id: "claims", key: "openClaims", label: "Open claims" },
  { id: "renewals", key: "upcomingRenewals", label: "Upcoming renewals" },
  { id: "travel", key: "openTravel", label: "Open travel requests" },
];

/**
 * One quiet card instead of alert tiles plus KPI tiles: the book as six numbers over hairlines,
 * and the four queues that need someone beneath as a tone dot, a count and a label. A cleared
 * queue drops to a grey dot so the counts that do need attention stand out.
 */
function GlanceCard({ setScreen, stats }: Nav & { stats: DashboardStats }) {
  const attentionRow = (a: (typeof ATTENTION)[number]) => {
    const n = stats.alerts[a.key];
    return (
      <button key={a.id} type="button" onClick={() => setScreen(a.id)} className="flex items-center gap-2 rounded-sm py-1 text-left text-[12.5px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30">
        <span className={cn("size-2 shrink-0 rounded-full", n ? `bg-current ${TONE_TEXT[a.tone]}` : "bg-border-strong")} />
        <span className={cn("font-semibold tabular-nums", n ? TONE_TEXT[a.tone] : "text-subtle")}>{n}</span>
        <span className="min-w-0 truncate">{a.label}</span>
      </button>
    );
  };
  return (
    // shrink-0: inside the viewport-page column, overflow-hidden would otherwise let this card be
    // squeezed below its content on short screens; the page scrolls instead.
    <div className="mb-4 shrink-0 overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <div className="grid grid-cols-6 gap-px bg-border-soft max-[1200px]:grid-cols-3 max-[640px]:grid-cols-2">
        {BOOK.map((b) => (
          <button key={b.key} type="button" onClick={() => setScreen(b.id)} className="bg-card px-4 py-3.5 text-left transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-brand/25">
            <div className="text-[22px] font-[760] leading-none tracking-[-0.02em] tabular-nums">{stats.kpis[b.key]}</div>
            <div className="mt-1.5 text-[12px] font-[550] text-muted-foreground">{b.label}</div>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-x-4 border-t border-border-soft bg-surface-2 px-4 py-2.5 max-[1200px]:grid-cols-2 max-[640px]:grid-cols-1">
        {ATTENTION.map(attentionRow)}
      </div>
    </div>
  );
}

/* ---------- Revenue widget ---------- */
function RevenueWidget({ setScreen, stats }: Nav & { stats: DashboardStats }) {
  const overlays = useOverlays();
  const persona = usePersona();
  const rows = stats.revenue.rows;
  // Bars compare peso pipelines only; non-PHP amounts are listed beside the figure,
  // never converted into the bar scale (DH15).
  const max = Math.max(...rows.map((r) => r.amounts.PHP ?? 0), 1);
  const items = rows.reduce((a, r) => a + r.count, 0);
  /** One figure per currency, PHP first; never summed across currencies (DH15). */
  const moneyParts = (amounts: Record<string, number>) => {
    const parts = Object.entries(amounts)
      .filter(([, amount]) => amount !== 0)
      .sort(([a], [b]) => (a === "PHP" ? -1 : b === "PHP" ? 1 : a.localeCompare(b)))
      .map(([currency, amount]) => money(amount, currency));
    return parts.length ? parts : [peso(0)];
  };
  // Theme tokens, not literals: these bars sit on --card and have to re-tint in dark.
  const colors: Record<string, string> = {
    Applications: "var(--green)",
    Renewals: "var(--blue)",
    Travel: "var(--amber)",
  };
  const icons: Record<string, IconName> = { Applications: "fileText", Renewals: "refresh", Travel: "plane" };
  const canSend = persona.role !== "agent"; // Admin & Staff only (§12)
  // Headline shows the peso figure; other currencies sit beneath it, never added in.
  const [headline, ...otherTotals] = moneyParts(stats.revenue.totals);

  return (
    <div className="mb-4 grid grid-cols-[1.1fr_2.4fr_auto] items-center gap-7 rounded-lg border border-border bg-card p-5 shadow-sm max-[1200px]:grid-cols-1">
      <div>
        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-muted-foreground">
          <I.wallet size={15} /> Revenue opportunity awaiting collection
        </div>
        <div className="mt-1.5 text-[33px] font-[780] leading-none tracking-[-0.035em] tabular-nums">{headline}</div>
        {otherTotals.length > 0 && (
          <div className="mt-1 text-[17px] font-[700] leading-none tracking-[-0.02em] tabular-nums text-muted-foreground">
            {otherTotals.join(" · ")}
          </div>
        )}
        <div className="mt-2 flex items-center gap-1.5 text-[12px] text-subtle">
          <I.trendUp size={13} className="text-brand" /> {items} item{items === 1 ? "" : "s"} across{" "}
          {rows.length} pipelines
        </div>
      </div>
      <div className="flex flex-col gap-2.5">
        {rows.map((row) => {
          const Ico = I[icons[row.source]];
          // Wide: label | bar | amount. Narrow: label and amount share the first
          // row and the bar spans beneath them, so nothing has to wrap.
          return (
            <div
              key={row.source}
              className="grid grid-cols-[248px_1fr_110px] items-center gap-3.5 max-[1200px]:grid-cols-[1fr_auto] max-[1200px]:gap-x-3 max-[1200px]:gap-y-1.5"
            >
              <span className="flex items-center gap-2 whitespace-nowrap text-[12.5px] font-[550] text-muted-foreground max-[1200px]:col-start-1 max-[1200px]:row-start-1">
                <Ico size={15} className="shrink-0" style={{ color: colors[row.source] }} />
                {row.source} awaiting payment
                <span className="tabular-nums text-subtle">· {row.count}</span>
              </span>
              <span className="h-[9px] overflow-hidden rounded-full bg-surface-3 max-[1200px]:col-span-2 max-[1200px]:row-start-2">
                <span className="block h-full rounded-full" style={{ width: `${((row.amounts.PHP ?? 0) / max) * 100}%`, background: colors[row.source] }} />
              </span>
              <span className="text-right text-[13.5px] font-bold leading-tight tabular-nums max-[1200px]:col-start-2 max-[1200px]:row-start-1">
                {moneyParts(row.amounts).map((part) => (
                  <span key={part} className="block whitespace-nowrap">{part}</span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex flex-col gap-2">
        {canSend && (
          <Btn variant="primary" onClick={() => overlays.openPaymentLinks()}>
            <I.send size={15} /> Log payment links
          </Btn>
        )}
        <Btn onClick={() => setScreen("payments")}>View breakdown</Btn>
      </div>
    </div>
  );
}

/* ---------- Queue tables (one shows at a time under the work-queue tabs) ---------- */
/**
 * Saved wizard drafts, above the submitted queue. They are stored as Lead applications, which the
 * queue and its count leave out, so without this list they never reach the dashboard.
 */
function UnfinishedApplications({ drafts }: { drafts: Application[] }) {
  const overlays = useOverlays();
  if (!drafts.length) return null;
  return (
    <section aria-label="Unfinished applications" className="border-b border-border-soft">
      <div className="px-[18px] pb-1 pt-2.5 text-[11.5px] font-semibold text-muted-foreground">
        Unfinished <span className="font-normal text-subtle">{drafts.length}</span>
      </div>
      <ul className="divide-y divide-border-soft">
        {drafts.map((a) => {
          const state = (a.wizardState ?? {}) as { productName?: string; displayName?: string };
          const product = a.productName || state.productName || a.applicationType || "No product yet";
          return (
            <li key={a.id} className="flex items-center gap-3 px-[18px] py-2.5 transition-colors hover:bg-hover">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{a.clientName || state.displayName || "Unnamed client"}</span>
                <span className="block truncate text-[11.5px] text-subtle">{product} · Saved {fmtDate(a.updatedAt)}</span>
              </span>
              <Btn size="sm" onClick={() => overlays.openWizard({ draftApplicationId: a.id })}>
                Continue
              </Btn>
            </li>
          );
        })}
      </ul>
      <div className="px-[18px] pb-1 pt-2.5 text-[11.5px] font-semibold text-muted-foreground">In progress</div>
    </section>
  );
}

function ApplicationsQueue({ rows }: { rows: Application[] }) {
  return (
    <QueueTable
      rows={rows}
      slice={6}
      empty="No applications need action right now."
      defaultSort={{ key: "createdAt", dir: "desc" }}
      columns={[
        { k: "referenceNo", label: "Application" },
        { k: "clientName", label: "Client" },
        { k: "productName", label: "Product" },
        { k: "status", label: "Status" },
        { k: "dateStarted", label: "Started" },
      ]}
      renderRow={(a) => (
        <>
          <Td><span className="whitespace-nowrap font-mono text-[12px] text-muted-foreground">{a.referenceNo ?? "—"}</span></Td>
          <Td><ClientCell name={a.clientName ?? "—"} sub={a.applicationType} /></Td>
          <Td className="text-muted-foreground">{a.productName ?? "—"}</Td>
          <Td><StatusBadge status={a.status} /></Td>
          <Td className="text-muted-foreground">{fmtDate(a.dateStarted)}</Td>
        </>
      )}
    />
  );
}

function RenewalsQueue({ rows }: { rows: Renewal[] }) {
  return (
    <QueueTable
      rows={rows}
      slice={6}
      empty="No renewals in the queue."
      defaultSort={{ key: "renewalDueDate", dir: "asc" }}
      columns={[
        { k: "clientName", label: "Client" },
        { k: "policyRef", label: "Policy" },
        { k: "renewalDueDate", label: "Renewal date" },
        { k: "status", label: "Status" },
        { k: "premiumAmount", label: "Premium", num: true },
      ]}
      renderRow={(r) => (
        <>
          <Td><ClientCell name={r.clientName ?? "—"} sub={r.policyNumber ?? undefined} /></Td>
          <Td className="text-muted-foreground">{r.policyRef ?? "—"}</Td>
          <Td>{r.renewalDueDate ? <DueCell days={daysUntil(r.renewalDueDate) ?? 0} label={fmtDate(r.renewalDueDate)} /> : "—"}</Td>
          <Td><StatusBadge status={r.status} /></Td>
          <Td className="text-right font-mono font-semibold tabular-nums">
            {r.premiumAmount != null ? peso(r.premiumAmount) : "—"}
          </Td>
        </>
      )}
    />
  );
}

function ClaimsQueue({ rows }: { rows: Claim[] }) {
  return (
    <QueueTable
      rows={rows}
      slice={5}
      empty="No claims need action right now."
      defaultSort={{ key: "updatedAt", dir: "desc" }}
      columns={[
        { k: "referenceNo", label: "Claim" },
        { k: "clientName", label: "Client" },
        { k: "status", label: "Status" },
      ]}
      renderRow={(c) => (
        <>
          <Td><span className="whitespace-nowrap font-mono text-[12px] text-muted-foreground">{c.referenceNo ?? "—"}</span></Td>
          <Td><ClientCell name={c.clientName ?? "—"} sub={c.claimType ?? undefined} /></Td>
          <Td><StatusBadge status={c.status} /></Td>
        </>
      )}
    />
  );
}

function TravelQueue({ rows }: { rows: TravelRequest[] }) {
  return (
    <QueueTable
      rows={rows}
      slice={5}
      empty="No travel requests in the queue."
      defaultSort={{ key: "departureDate", dir: "asc" }}
      columns={[
        { k: "clientName", label: "Client" },
        { k: "destination", label: "Destination" },
        { k: "status", label: "Status" },
      ]}
      renderRow={(t) => (
        <>
          <Td><ClientCell name={t.clientName ?? "—"} sub={fmtDate(t.departureDate)} /></Td>
          <Td className="font-[550]">{t.destination ?? "—"}</Td>
          <Td><StatusBadge status={t.status} /></Td>
        </>
      )}
    />
  );
}

/* ---------- Work panels (bodies of the dashboard's work tabs) ---------- */
function TasksPanel({ tasks }: { tasks: RealTask[] }) {
  const overlays = useOverlays();
  const [, startTransition] = useTransition();
  const persona = usePersona();
  const [draftId, setDraftId] = useState<string | null>(null);

  /**
   * Ticking a box is a local, reversible edit, so it paints immediately and the
   * server catches up. `toggleTaskAction` already revalidates /dashboard, so no
   * router.refresh() is needed — the optimistic value holds until that fresh
   * data arrives, then React drops it. If the action fails the optimistic edit
   * is discarded the same way and the row snaps back, with a toast to say why.
   */
  const [shownTasks, toggleOptimistic] = useOptimistic(tasks, (state: RealTask[], id: string) =>
    state.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
  );

  const toggle = (t: RealTask) =>
    startTransition(async () => {
      toggleOptimistic(t.id);
      try {
        const res = await toggleTaskAction(t.id);
        if (!res.ok) overlays.toast("Couldn’t update task", res.error);
      } catch {
        // The action only returns { ok: false } for errors it reaches the server
        // to discover. A dropped connection rejects instead, and an unhandled
        // rejection here would escape the transition and take the widget down.
        overlays.toast("Couldn’t update task", "Check your connection and try again.");
      }
    });

  const overdueCount = shownTasks.filter((t) => !t.done && taskBucket(t.dueDate).bucket === "overdue").length;
  const draftModal = persona.role !== "agent" && draftId ? (
    <RenewalEmailDraftModal key={draftId} draftId={draftId} onClose={() => setDraftId(null)} />
  ) : null;

  // The Tasks page in small: Open/Done/All and type filters, then the same three due columns.
  const [show, setShow] = useState<"open" | "done" | "all">("open");
  const [type, setType] = useState("All");
  const openCount = shownTasks.filter((t) => !t.done).length;
  const types = [...new Set(shownTasks.map((t) => t.tag))].sort((a, b) => {
    const order = Object.keys(TAG_TONE);
    return (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b);
  });
  const visible = [...shownTasks]
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"))
    .filter((t) => (show === "open" ? !t.done : show === "done" ? t.done : true) && (type === "All" || t.tag === type));
  const BUCKETS: { key: TaskBucket; tone: string }[] = [{ key: "overdue", tone: "red" }, { key: "today", tone: "amber" }, { key: "week", tone: "blue" }];

  return (
    // Fills the work card's tab panel; each column scrolls on its own (stacked into one scroll when narrow).
    <div className="absolute inset-0 flex flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2.5 border-b border-border-soft px-[18px] py-2">
        <div role="group" aria-label="Show tasks" className="flex rounded-md border border-border bg-surface-3 p-0.5">
          {([["open", "Open", openCount], ["done", "Done", shownTasks.length - openCount], ["all", "All", shownTasks.length]] as const).map(([id, text, n]) => (
            <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)} className={cn("inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-0.5 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30", show === id ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground")}>
              {text}<span className="text-[11px] tabular-nums text-subtle">{n}</span>
            </button>
          ))}
        </div>
        <select aria-label="Task type" value={type} onChange={(e) => setType(e.target.value)} className="h-7 rounded-md border border-border-strong bg-card px-2 text-[12px] font-semibold text-foreground">
          <option value="All">All types</option>
          {types.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
        </select>
        {overdueCount > 0 && show !== "done" && <span className="ml-auto text-[12px] font-semibold text-red">{overdueCount} late</span>}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-3 divide-x divide-border-soft max-[1100px]:grid-cols-1 max-[1100px]:divide-x-0 max-[1100px]:overflow-y-auto">
        {BUCKETS.map((b) => {
          const items = visible.filter((t) => taskBucket(t.dueDate).bucket === b.key);
          return (
            <section key={b.key} aria-label={BUCKET_LABEL[b.key]} className="flex min-h-0 flex-col">
              <h4 className="sticky top-0 z-10 flex items-center gap-2 border-b border-border-soft bg-surface-2 px-[18px] py-1.5 text-[11.5px] font-bold uppercase tracking-[0.05em] text-muted-foreground">
                <span className="size-2 rounded-full" style={{ background: `var(--${b.tone})` }} aria-hidden="true" />{BUCKET_LABEL[b.key]}<span className="font-semibold tabular-nums text-subtle">{items.length}</span>
              </h4>
              <div className="min-h-0 flex-1 divide-y divide-border-soft overflow-y-auto overscroll-contain max-[1100px]:overflow-visible">
                {items.length === 0
                  ? <p className="px-[18px] py-3 text-[12.5px] text-muted-foreground">{shownTasks.length === 0 ? "No tasks yet. Add one with New task." : "Nothing here."}</p>
                  : items.map((t) => <TaskRow key={t.id} task={t} onToggle={() => toggle(t)} onOpenDraft={persona.role !== "agent" ? () => setDraftId(t.renewalDraftId) : undefined} />)}
              </div>
            </section>
          );
        })}
      </div>
      {draftModal}
    </div>
  );
}

/** activity_type prefix → feed icon/tone for the activity widget. */
const ACT_META: Record<string, { icon: IconName; tone: Tone }> = {
  policy: { icon: "shield", tone: "green" },
  payment: { icon: "peso", tone: "green" },
  claim: { icon: "clipboard", tone: "red" },
  travel: { icon: "plane", tone: "blue" },
  document: { icon: "upload", tone: "slate" },
  renewal: { icon: "refresh", tone: "amber" },
  client: { icon: "user", tone: "violet" },
  lead: { icon: "trendUp", tone: "violet" },
  application: { icon: "fileText", tone: "blue" },
  group: { icon: "building", tone: "blue" },
  task: { icon: "checkSquare", tone: "slate" },
  campaign: { icon: "send", tone: "violet" },
  contact: { icon: "user", tone: "slate" },
  dependent: { icon: "users", tone: "slate" },
};

function ActivityFeed({ stats }: { stats: DashboardStats }) {
  return (
    <div className="py-1.5">
      {stats.activity.length === 0 && (
        <div className="px-[18px] py-3 text-[12.5px] text-subtle">No activity yet.</div>
      )}
      {stats.activity.map((a, idx) => {
        const meta = ACT_META[a.type.split(".")[0]] ?? { icon: "clock" as IconName, tone: "slate" as Tone };
        const Ico = I[meta.icon];
        return (
        <div key={a.id} className="relative flex gap-3 px-[18px] py-2.5">
          <div className="relative flex shrink-0 flex-col items-center">
            <div className={cn("z-10 grid size-[28px] place-items-center rounded-lg", TONE_SOFT[meta.tone])}>
              <Ico size={14} />
            </div>
            {idx < stats.activity.length - 1 && (
              <div className="absolute -bottom-[18px] left-1/2 top-[28px] w-0.5 -translate-x-1/2 bg-border" />
            )}
          </div>
          <div className="flex-1 pb-1.5 pt-0.5">
            <div className="text-[13px] leading-snug">
              {a.actorName && <b className="font-[650]">{a.actorName} </b>}
              {a.summary}
            </div>
            <div className="mt-0.5 text-[11.5px] text-subtle">{a.when}</div>
          </div>
        </div>
        );
      })}
    </div>
  );
}

function RelationshipPanel({ touchpoints }: { touchpoints: TouchpointRow[] }) {
  const { openContact } = useRecordNav();
  const tone: Record<string, Tone> = { birthday: "violet", anniversary: "green", renurture: "amber" };
  const ico: Record<string, IconName> = { birthday: "cake", anniversary: "award", renurture: "refresh" };
  const top = touchpoints.slice(0, 6);
  return (
    <div>
      {top.length === 0 && (
        <div className="px-[18px] py-3 text-[12.5px] text-subtle">No touchpoints coming up.</div>
      )}
      {top.map((r) => {
        const Ico = I[ico[r.type]];
        return (
          <button
            key={r.clientId + r.type}
            onClick={() => openContact(r.clientId)}
            className="flex w-full items-center gap-3 border-b border-border-soft px-[18px] py-[11px] text-left transition-colors last:border-b-0 hover:bg-hover"
          >
            <div className={cn("grid size-[34px] shrink-0 place-items-center rounded-[9px]", TONE_SOFT[tone[r.type]])}>
              <Ico size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold">{r.name}</div>
              <div className="mt-px text-[11.5px] text-muted-foreground">{r.sub}</div>
            </div>
            <span className={cn(
              "whitespace-nowrap rounded-full px-2.5 py-[3px] text-[11px] font-bold",
              r.daysUntil <= 7 ? "bg-amber-soft text-amber" : "bg-surface-3 text-muted-foreground",
            )}>
              {r.when}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Export ---------- */

const EXPORT_OPTIONS = [
  { format: "xlsx", label: "Excel workbook", ext: ".xlsx" },
  { format: "ods", label: "OpenDocument", ext: ".ods" },
  { format: "csv", label: "Summary CSV", ext: ".csv" },
] as const;

/**
 * Export menu. Each item is a plain anchor to the export route rather than a
 * fetch + Blob: the route already answers with `Content-Disposition:
 * attachment`, so the browser downloads it without leaving the page, the
 * session cookie rides along automatically, nothing is buffered in JS memory,
 * and right-click / middle-click keep working.
 */
function ExportMenu() {
  const overlays = useOverlays();
  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <Btn>
            <I.download size={15} /> Export
          </Btn>
        }
      />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} className="z-50 outline-none">
          <Popover.Popup className="w-[260px] max-w-[calc(100vw-24px)] overflow-hidden rounded-lg border border-border bg-card shadow-pop outline-none">
            <Popover.Title className="border-b border-border-soft px-4 py-3 text-[13.5px] font-bold">
              Export dashboard
            </Popover.Title>
            <div className="p-1.5">
              {EXPORT_OPTIONS.map((o) => (
                <a
                  key={o.format}
                  href={`/api/dashboard/export?format=${o.format}`}
                  download
                  onClick={() =>
                    overlays.toast("Preparing export", `Your ${o.ext} download will start shortly.`)
                  }
                  className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-hover focus-visible:bg-hover focus-visible:outline-none"
                >
                  <I.download size={15} className="shrink-0 text-subtle" />
                  <span className="min-w-0 text-[13px] font-[550]">
                    {o.label} <span className="font-mono text-[11.5px] text-subtle">{o.ext}</span>
                  </span>
                </a>
              ))}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * The export route answers with a file, so it has no way to surface an error as
 * a toast — on failure it redirects back here with `?exportError=1`, which this
 * turns into one and then clears from the URL.
 */
function useExportErrorToast() {
  const params = useSearchParams();
  const router = useRouter();
  const overlays = useOverlays();
  const failed = params.get("exportError") === "1";
  useEffect(() => {
    if (!failed) return;
    overlays.toast("Export failed", "We couldn't build the file. Please try again.");
    router.replace("/dashboard");
  }, [failed, overlays, router]);
}

/* ---------- Assembly ---------- */

/**
 * Greeting + date, both pinned to Asia/Manila. The brokerage works one timezone,
 * and pinning it also keeps the server render and the client hydration agreeing
 * on the same day and hour regardless of where the server runs.
 */
function manilaHeading() {
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("en-PH", {
      timeZone: MANILA,
      hour: "numeric",
      hour12: false,
    }).format(now),
  );
  return {
    greeting: hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening",
    dateStr: now.toLocaleDateString("en-PH", {
      timeZone: MANILA,
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
  };
}
const MANILA = "Asia/Manila";

export function Dashboard({
  stats,
  queues,
  tasks = [],
  touchpoints = [],
}: {
  stats: DashboardStats;
  queues: DashboardQueues;
  tasks?: RealTask[];
  touchpoints?: TouchpointRow[];
}) {
  const setScreen = useScreenNav();
  const persona = usePersona();
  useExportErrorToast();
  const { greeting, dateStr } = manilaHeading();
  const overlays = useOverlays();
  // One card for everything that needs doing: tasks, the four record queues, then relationships.
  // `noun` words the "View all …" link, since the queue labels carry the word "queue".
  const WORK_TABS = [
    { id: "tasks", label: "My tasks", noun: "tasks", count: tasks.filter((t) => !t.done).length, screen: "tasks" },
    { id: "applications", label: "Applications queue", noun: "applications", count: stats.kpis.applicationsInProgress, screen: "applications" },
    { id: "renewals", label: "Renewals queue", noun: "renewals", count: stats.kpis.upcomingRenewals, screen: "renewals" },
    { id: "claims", label: "Claims queue", noun: "claims", count: stats.kpis.openClaims, screen: "claims" },
    { id: "travel", label: "Travel queue", noun: "travel requests", count: stats.kpis.openTravel, screen: "travel" },
    { id: "relationship", label: "Relationships", noun: "relationships", count: touchpoints.length, screen: "relationship" },
  ] as const;
  type WorkTab = (typeof WORK_TABS)[number]["id"];
  const [workTab, setWorkTab] = useState<WorkTab>("tasks");
  const activeWork = WORK_TABS.find((w) => w.id === workTab) ?? WORK_TABS[0];
  const workPanel = (id: WorkTab) =>
    id === "tasks" ? <TasksPanel tasks={tasks} />
      : id === "applications" ? <><UnfinishedApplications drafts={queues.drafts} /><ApplicationsQueue rows={queues.applications} /></>
        : id === "renewals" ? <RenewalsQueue rows={queues.renewals} />
          : id === "claims" ? <ClaimsQueue rows={queues.claims} />
            : id === "travel" ? <TravelQueue rows={queues.travel} />
              : <RelationshipPanel touchpoints={touchpoints} />;
  const workActions = (
    <span className="flex shrink-0 items-center gap-3 pb-1.5 pr-1">
      {workTab === "tasks" && (
        <CardLink onClick={() => overlays.openAddTask()}>
          <I.plus size={13} /> New task
        </CardLink>
      )}
      <CardLink onClick={() => setScreen(activeWork.screen)}>
        {workTab === "tasks" ? "Open board" : `View all ${activeWork.noun}`} <I.chevRight size={13} />
      </CardLink>
    </span>
  );
  const [activityOpen, setActivityOpen] = useState(false);
  // Fills the rest of the screen (at least 320px); tabs and the active list scroll inside the card.
  const workCard = (
    <Card className="grid min-h-[320px] flex-1 grid-cols-[220px_1fr] grid-rows-[minmax(0,1fr)] overflow-hidden max-[900px]:grid-cols-1 max-[900px]:grid-rows-[auto_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col overflow-y-auto border-r border-border-soft bg-card p-2 max-[900px]:flex-row max-[900px]:overflow-x-auto max-[900px]:overflow-y-hidden max-[900px]:border-b max-[900px]:border-r-0" role="tablist" aria-label="Work" aria-orientation="vertical">
        {WORK_TABS.map((w) => {
          const on = workTab === w.id;
          return (
            <button key={w.id} type="button" role="tab" aria-selected={on} onClick={() => setWorkTab(w.id)}
              className={cn("mb-px flex min-h-[37px] shrink-0 items-center gap-[11px] rounded-sm px-[11px] py-1.5 text-left text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30", on ? "bg-brand-soft font-[650] text-brand-hover" : "font-[550] text-muted-foreground hover:bg-hover hover:text-foreground")}>
              <span className="flex-1">
                <span className="block">{w.label}</span>
                {w.id === "applications" && queues.drafts.length > 0 && (
                  <span className="block text-[11px] font-normal text-subtle">{queues.drafts.length} unfinished</span>
                )}
              </span>
              <span className={cn("grid h-[19px] min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums", on ? "bg-brand text-white" : w.count ? "bg-surface-3 text-muted-foreground" : "text-subtle")}>{w.count}</span>
            </button>
          );
        })}
      </div>
      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-soft px-[18px] pt-3">
          <h3 className="pb-2.5 text-[14.5px] font-[650]">{activeWork.label}</h3>
          {workActions}
        </div>
        <div role="tabpanel" aria-label={activeWork.label} tabIndex={0} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
          {workPanel(workTab)}
        </div>
      </div>
    </Card>
  );
  return (
    // One screen: the header, glance and revenue stay put while the work card's list scrolls inside it.
    // If the window is too short for the card's minimum height, this page region scrolls instead of the shell.
    <div className="viewport-page flex h-full min-h-0 flex-col overflow-y-auto">
      <PageHead
        title={`${greeting}, ${persona.userName.split(" ")[0]}`}
        /* One expression, not `{dateStr} · text`: the React Compiler's SSR output
           drops the leading space of a text node that follows an expression,
           which hydration then rejects. */
        sub={`${dateStr} · Here’s what needs your attention today.`}
        actions={
          <div className="flex items-center gap-2">
            <ActivityDrawerButton count={stats.activity.length} open={activityOpen} onClick={() => setActivityOpen((v) => !v)} />
            {persona.can("dashboard", "export") && <ExportMenu />}
          </div>
        }
      />
      <GlanceCard setScreen={setScreen} stats={stats} />
      <RevenueWidget setScreen={setScreen} stats={stats} />
      {workCard}
      {activityOpen && <ActivityDrawer title="Recent activity" onClose={() => setActivityOpen(false)}><ActivityFeed stats={stats} /></ActivityDrawer>}
    </div>
  );
}
