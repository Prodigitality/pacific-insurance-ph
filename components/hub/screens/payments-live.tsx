"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";

import type { Payment } from "@/lib/repositories/payments";
import { installmentLabel } from "@/lib/repositories/payments/payment.entity";
import type { CommissionTrackerRow } from "@/lib/queries/commission-tracker";
import type { ExternalContact } from "@/lib/repositories/external-contacts/external-contact.entity";
import { cn } from "@/lib/utils";
import { money, moneyTotals } from "@/lib/format";
import { I } from "../icons";
import { useRecordNav } from "../nav";
import { useOverlays } from "../overlays/overlay-provider";
import { VerifyPaymentDrawer } from "../overlays/verify-payment";
import { Btn, StatusBadge } from "../primitives";
import { ClientCell, Row, Td } from "../table";
import { CommissionsLive } from "./commissions-live";
import { ListScreen } from "./list-screen";

/**
 * Payments — Collections + Commissions tabs (see payments-page.md), wired to the payments and commissions tables.
 */

const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) : "—";

export function PaymentsLive({
  payments,
  commissions,
  commissionContacts,
  travelFilter = null,
}: {
  payments: Payment[];
  commissions: CommissionTrackerRow[];
  commissionContacts: ExternalContact[];
  /** Collections narrowed server-side to one Travel request (`/payments?travelRequestId=`). */
  travelFilter?: { id: string; referenceNo: string | null } | null;
}) {
  const { openContact, prefetchContact } = useRecordNav();
  const [tab, setTab] = useState<"collections" | "commissions">("collections");
  const [verify, setVerify] = useState<Payment | null>(null);

  // Collections / Commissions sit in the header beside Export, with record counts; the divider
  // separates navigation from the page actions.
  const views = [
    { id: "collections" as const, label: "Collections", n: payments.length },
    { id: "commissions" as const, label: "Commissions", n: commissions.length },
  ];
  const viewSwitch = (
    <div className="flex items-center gap-2.5">
      <div role="group" aria-label="Payments view" className="flex h-9 items-center rounded-md border border-border bg-surface-3 p-0.5">
        {views.map((v) => (
          <button key={v.id} type="button" aria-pressed={tab === v.id} onClick={() => setTab(v.id)} className={cn("inline-flex h-full items-center gap-1.5 rounded-[5px] px-3 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25", tab === v.id ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground")}>
            {v.label}
            <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", tab === v.id ? "bg-brand-soft text-brand-hover" : "bg-surface-2 text-subtle")}>{v.n}</span>
          </button>
        ))}
      </div>
      <span className="h-6 w-px bg-border max-[900px]:hidden" aria-hidden="true" />
    </div>
  );

  /* ------------------------------ collections ------------------------------ */
  const totals = (status: string) => {
    const byCurrency = new Map<string, number>();
    for (const payment of payments.filter((payment) => payment.status === status)) {
      const currency = payment.currency ?? "PHP";
      byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + (payment.amount ?? 0));
    }
    return moneyTotals(byCurrency);
  };
  const cnt = (st: string) => payments.filter((p) => p.status === st).length;

  const collections = (
    <ListScreen
      title="Payments"
      viewSwitch={viewSwitch}
      sub={travelFilter ? (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            Showing collections for Travel request{" "}
            <span className="font-semibold text-foreground">{travelFilter.referenceNo ?? travelFilter.id.slice(0, 8)}</span>
          </span>
          <Link href="/payments" className="font-semibold text-brand-hover hover:underline">All payments</Link>
        </span>
      ) : "Premium collection across Applications, Renewals & Travel · verify payments and capture the OR number"}
      icon={I.peso}
      stats={[
        { val: totals("Awaiting"), label: `Awaiting payment · ${cnt("Awaiting")}`, color: "var(--amber)" },
        { val: cnt("Received"), label: "Received · unverified", color: "var(--blue)" },
        { val: cnt("Verified"), label: "Verified · OR in", color: "var(--brand)" },
        { val: totals("Overdue"), label: `Overdue · ${cnt("Overdue")}`, color: "var(--red)" },
      ]}
      filters={["Awaiting", "Received", "Verified", "Overdue"]}
      filters2={["Application", "Renewal", "Travel", "Policy"]}
      filters2Label="Source"
      rows={payments.map((p) => ({ ...p, _filter: p.status, _filter2: p.source }))}
      defaultSort={{ key: "createdAt", dir: "desc" }}
      emptyText={travelFilter ? "No collections for this Travel request yet." : "No payments tracked yet."}
      columns={[
        { k: "referenceNo", label: "Payment ref" },
        { k: "clientName", label: "Client" },
        { k: "source", label: "Source" },
        { k: "amount", label: "Amount", num: true },
        { k: "paymentMethod", label: "Method" },
        { k: "status", label: "Status" },
        { k: "orNumber", label: "OR number" },
        { k: "paymentDate", label: "Date" },
        { k: "id", label: "" },
      ]}
      renderRow={(p) => (
        <Row key={p.id} onClick={() => p.clientId && openContact(p.clientId)} onMouseEnter={() => p.clientId && prefetchContact(p.clientId)}>
          <Td><span className="font-mono text-[12px] text-muted-foreground">{p.referenceNo ?? "—"}</span></Td>
          <Td><ClientCell name={p.clientName ?? "—"} sub={`${p.sourceRef ?? ""}${installmentLabel(p) ? ` · ${installmentLabel(p)}` : ""}` || undefined} /></Td>
          <Td><SourceCell payment={p} /></Td>
          <Td className="text-right font-mono font-semibold tabular-nums">{p.amount != null ? money(p.amount, p.currency) : "—"}</Td>
          <Td className="text-muted-foreground">{p.paymentMethod ?? "—"}</Td>
          <Td><StatusBadge status={p.status} /></Td>
          <Td>{p.orNumber ? <span className="font-mono text-[12px]">{p.orNumber}</span> : <span className="text-subtle">—</span>}</Td>
          <Td className="text-muted-foreground">{fmtDate(p.paymentDate ?? p.createdAt)}</Td>
          {/* Trailing action: no left padding and a short visible label (full name for AT) so all
              nine columns fit a 1440px viewport without the card clipping the button. */}
          <Td className="pl-0 pr-3.5">
            <span onClick={(e) => e.stopPropagation()}>
              {p.status === "Verified" ? (
                <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand">
                  <I.check size={13} /> Verified
                </span>
              ) : (
                <Btn size="sm" aria-label="Verify Payment" title="Verify Payment" onClick={() => setVerify(p)}>
                  <I.peso size={13} /> Verify
                </Btn>
              )}
            </span>
          </Td>
        </Row>
      )}
    />
  );

  return (
    <>
    {tab === "collections" ? collections : <CommissionsLive commissions={commissions} commissionContacts={commissionContacts} viewSwitch={viewSwitch} />}
    {verify && <VerifyPaymentDrawer payment={verify} onClose={() => setVerify(null)} />}
    </>
  );
}

/** Source type + reference, linking to the record the payment belongs to. */
function SourceCell({ payment: p }: { payment: Payment }) {
  const router = useRouter();
  const overlays = useOverlays();
  const { openContact } = useRecordNav();

  let go: (() => void) | null = null;
  if (p.source === "Application" && p.applicationId) {
    const id = p.applicationId;
    go = () => overlays.openApplicationRequirements(id);
  } else if (p.source === "Travel" && p.travelRequestId) {
    const id = p.travelRequestId;
    go = () => overlays.openTravelWorkflow(id);
  } else if (p.source === "Renewal") {
    go = () => router.push("/renewals");
  } else if (p.source === "Policy" && p.clientId) {
    const id = p.clientId;
    go = () => openContact(id);
  }

  if (!go) return <span className="text-[12.5px] text-muted-foreground">{p.source}</span>;
  const run = go;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        run();
      }}
      className="rounded-sm text-left text-[12.5px] font-semibold text-brand-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      {p.source}
      {p.sourceRef ? ` · ${p.sourceRef}` : ""}
    </button>
  );
}
