"use client";

import { Menu } from "@base-ui/react/menu";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { assignCommissionContactAction, fileCommissionVoucherAction, updateCommissionAction } from "@/app/(app)/payments/actions";
import { PdfUpload } from "@/components/documents/pdf-upload";
import type { ExternalContact } from "@/lib/repositories/external-contacts/external-contact.entity";
import type { CommissionTrackerRow } from "@/lib/queries/commission-tracker";
import { computeCommission, VAT_BASE_FACTOR, WITHHOLDING_TAX_RATE } from "@/lib/commissions/compute";
import { money, moneyTotals } from "@/lib/format";
import { I } from "../icons";
import { useRecordNav } from "../nav";
import { useOverlays } from "../overlays/overlay-provider";
import { Modal } from "../overlays/modal";
import { usePersona } from "../persona";
import { Avatar, Btn, StatusBadge } from "../primitives";
import { Row, Td } from "../table";
import { ListScreen } from "./list-screen";

/** DB voucher_status → design display label. */
const COMM_LABEL: Record<string, string> = {
  "Voucher Pending": "Requested",
  "Issue / Follow-Up Required": "Follow-up",
  Received: "Received",
  Paid: "Paid",
  "Not Started": "Not started",
  "Waiting for OR": "Waiting for OR",
};

const fmtDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "—";

/** Reusable commission tracker rendered at /commissions and under Payments. */
export function CommissionsLive({ commissions, commissionContacts, viewSwitch }: { commissions: CommissionTrackerRow[]; commissionContacts: ExternalContact[]; viewSwitch?: ReactNode }) {
  const router = useRouter();
  const overlays = useOverlays();
  const persona = usePersona();
  const { openContact } = useRecordNav();
  const [, startTransition] = useTransition();

  const label = (commission: CommissionTrackerRow) => COMM_LABEL[commission.status] ?? commission.status;
  const count = (displayLabel: string) =>
    commissions.filter((commission) => label(commission) === displayLabel).length;
  const paidTotals = new Map<string, number>();
  const paidEstimates = new Map<string, number>();
  let paidMissingActual = 0;
  for (const commission of commissions.filter((entry) => label(entry) === "Paid")) {
    if (commission.amount != null) {
      const currency = commission.currency ?? commission.premiumCurrency ?? "PHP";
      paidTotals.set(currency, (paidTotals.get(currency) ?? 0) + commission.amount);
    } else {
      paidMissingActual += 1;
      if (commission.estimatedAmount != null) {
        const currency = commission.currency ?? commission.premiumCurrency ?? "PHP";
        paidEstimates.set(currency, (paidEstimates.get(currency) ?? 0) + commission.estimatedAmount);
      }
    }
  }
  const canSeeAmounts = persona.role !== "agent";
  // Server booleans reflect the real role; the "View as" preview narrows them (agents never act on commissions).
  const canAct = persona.role !== "agent";

  const updateStep = async (commission: CommissionTrackerRow, step: "follow-up" | "paid") => {
    if (!commission.canUpdateCommission) return;
    if (step === "paid" && !await overlays.confirm({
      title: "Record commission payment",
      message: "Record this commission as paid. This does not file a carrier voucher or turn an estimate into an actual amount.",
      confirmLabel: "Record payment",
    })) return;
    startTransition(async () => {
      const result = await updateCommissionAction(commission.id, step);
      if (result.ok) {
        overlays.toast(step === "paid" ? "Commission payment recorded" : "Follow-up logged",
          `${commission.clientName ?? "Client"} · OR ${commission.orNumber ?? "—"}.`);
        router.refresh();
      } else {
        overlays.toast("Couldn’t update commission", result.error);
      }
    });
  };

  const requestVoucher = (commission: CommissionTrackerRow) => {
    if (!commission.canUpdateCommission || !commission.clientId || !commission.pacificCrossContactId || commission.pacificCrossContactStatus !== "Active" || !commission.pacificCrossContactEmail) return;
    overlays.openEngage(
      "Request Commission Voucher",
      {
        clientId: commission.clientId,
        name: commission.clientName ?? "Client",
        email: commission.pacificCrossContactEmail,
        externalContactId: commission.pacificCrossContactId,
        product: `OR ${commission.orNumber ?? "—"} — ${commission.clientName ?? ""} (${commission.policyRef ?? "policy"})`,
        premium: commission.estimatedAmount,
        record: commission.policyId ? { kind: "policy", id: commission.policyId } : null,
      },
      // Runs only after Gmail accepted the request; a failed status update never invites a resend.
      () =>
        startTransition(async () => {
          const result = await updateCommissionAction(commission.id, "requested");
          if (!result.ok) overlays.toast("Email sent — update the commission manually", `The voucher request was sent, but the commission status couldn’t be updated: ${result.error}`);
          router.refresh();
        }),
    );
  };

  const assignContact = (commission: CommissionTrackerRow, contactId: string) => {
    if (!commission.canUpdateCommission) return;
    startTransition(async () => {
      const result = await assignCommissionContactAction(commission.id, contactId || null);
      if (!result.ok) overlays.toast("Couldn’t assign contact", result.error);
      router.refresh();
    });
  };

  const contactReady = (c: CommissionTrackerRow) =>
    Boolean(c.clientId && c.pacificCrossContactId && c.pacificCrossContactStatus === "Active" && c.pacificCrossContactEmail);
  const hasActions = (c: CommissionTrackerRow) => canAct && (c.canFileVoucher || c.canUpdateCommission);
  const itemCls = "flex w-full cursor-default flex-col items-start rounded-md px-2.5 py-1.5 text-left text-[13px] font-[550] outline-none data-[highlighted]:bg-hover data-[disabled]:cursor-not-allowed data-[disabled]:text-subtle";

  /**
   * The Status chip is the actions button (like the Applications requirements cell): it opens every
   * commission step in one menu, each with a hint, and says why an unavailable step is blocked.
   * The menu is portalled, so the scrolling table never clips it.
   */
  const statusCell = (c: CommissionTrackerRow) => {
    const status = label(c);
    if (!hasActions(c)) return <StatusBadge status={status} />;
    const menu = (openFiling: (() => void) | null) => (
      <Menu.Root>
        <Menu.Trigger
          aria-label={`${status}: commission actions for ${c.clientName ?? c.orNumber ?? "commission"}`}
          className="inline-flex items-center gap-1 rounded-md border border-transparent px-1 py-0.5 hover:border-border-strong hover:bg-card focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25 data-[popup-open]:border-brand data-[popup-open]:bg-brand-soft"
        >
          <StatusBadge status={status} />
          <I.chevDown size={13} className="text-subtle" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner side="bottom" align="start" sideOffset={6} className="z-50 outline-none">
            <Menu.Popup className="w-[248px] rounded-lg border border-border bg-card p-1 shadow-pop outline-none">
              {!c.clientId && c.canUpdateCommission && <p className="px-2.5 py-1.5 text-[12px] text-red">No client on this commission; a voucher can’t be filed.</p>}
              {openFiling && (
                <Menu.Item className={itemCls} disabled={!c.clientId} onClick={openFiling}>
                  {c.voucherDocumentId ? "Replace voucher" : "File voucher"}
                  <span className="text-[11.5px] font-normal text-subtle">Upload the carrier’s original PDF</span>
                </Menu.Item>
              )}
              {c.canUpdateCommission && !c.voucherDocumentId && (
                <>
                  <Menu.Item className={itemCls} disabled={!contactReady(c)} onClick={() => requestVoucher(c)}>
                    Request voucher
                    <span className="text-[11.5px] font-normal text-subtle">{contactReady(c) ? `Email ${c.pacificCrossContactName ?? "the commission contact"}` : "Assign an active commission contact first"}</span>
                  </Menu.Item>
                  <Menu.Item className={itemCls} onClick={() => void updateStep(c, "follow-up")}>Log follow-up</Menu.Item>
                </>
              )}
              {c.canUpdateCommission && status !== "Paid" && (
                <>
                  <div className="my-1 h-px bg-border-soft" />
                  <Menu.Item className={itemCls} onClick={() => void updateStep(c, "paid")}>
                    Mark paid
                    <span className="text-[11.5px] font-normal text-subtle">Records payment; doesn’t file a voucher</span>
                  </Menu.Item>
                </>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    );
    // Menu clicks bubble through the portal in React; stop them before the row opens the contact.
    return (
      <span className="inline-flex" onClick={(event) => event.stopPropagation()}>
        {c.canFileVoucher ? <VoucherFilingControl commission={c} renderTrigger={(openFiling) => menu(openFiling)} /> : menu(null)}
      </span>
    );
  };

  return (
    <ListScreen
      title="Commissions"
      sub="Commission payments and carrier voucher filing"
      viewSwitch={viewSwitch}
      icon={I.peso}
      stats={[
        { val: count("Requested"), label: "Requested", color: "var(--violet)" },
        { val: count("Follow-up"), label: "Follow-up pending", color: "var(--amber)" },
        { val: commissions.filter((commission) => commission.voucherDocumentId && commission.canReadVoucher).length, label: "Originals filed · visible", color: "var(--blue)" },
        { val: canSeeAmounts ? moneyTotals(paidTotals) : "Restricted", label: `Paid actual amounts · ${count("Paid")} paid`, color: "var(--brand)" },
        { val: canSeeAmounts ? moneyTotals(paidEstimates) : "Restricted", label: `Estimates only · ${paidMissingActual} paid without actual`, color: "var(--amber)" },
      ]}
      filters={["Requested", "Follow-up", "Received", "Paid"]}
      rows={commissions.map((commission) => ({ ...commission, _filter: label(commission) }))}
      defaultSort={{ key: "createdAt", dir: "desc" }}
      emptyText="No commissions yet — verify a payment with an OR number to start one."
      columns={[
        { k: "orNumber", label: "OR number" },
        { k: "clientName", label: "Client" },
        { k: "status", label: "Status" },
        { k: "estimatedAmount", label: "Commission", num: true },
        { k: "policyRef", label: "Policy" },
        { k: "clientId", label: "Commission contact" },
        { k: "followUpDate", label: "Last follow-up" },
        { k: "voucherReference", label: "Carrier voucher" },
      ]}
      renderRow={(c) => (
        <Row key={c.id} onClick={() => c.clientId && openContact(c.clientId)}>
          <Td><span className="font-mono text-[12px]">{c.orNumber ?? "—"}</span></Td>
          <Td>
            <div className="flex items-center gap-2.5">
              <Avatar name={c.clientName ?? "—"} size={28} />
              <span className="text-[13px] font-semibold">{c.clientName ?? "—"}</span>
            </div>
          </Td>
          <Td>
            {statusCell(c)}
            {label(c) === "Paid" && c.paidDate && <div className="mt-1 text-[11px] text-subtle">Paid {fmtDate(c.paidDate)}</div>}
          </Td>
          <Td className="text-right font-mono font-semibold tabular-nums">
            {canSeeAmounts ? (
              c.amount != null ? (
                <span>
                  {money(c.amount, c.currency ?? c.premiumCurrency)}
                  <span className="block text-[11px] font-normal text-subtle">Actual amount</span>
                </span>
              ) : c.estimatedAmount != null ? (
                <span className="text-muted-foreground">
                  Estimate · {money(c.estimatedAmount, c.currency ?? c.premiumCurrency)}
                  {c.ratePct != null && <span className="block text-[11px] font-normal text-subtle">{c.ratePct}% · net of VAT and WHT</span>}
                  <CommissionBreakdownToggle commission={c} />
                </span>
              ) : <CommissionRatePending commission={c} />
            ) : <span title="Hidden — commission amounts are restricted for your role" className="text-subtle">•••••</span>}
          </Td>
          <Td className="text-muted-foreground">{c.policyRef ?? "—"}</Td>
          <Td>
            {canAct && c.canUpdateCommission ? (
              <span onClick={(event) => event.stopPropagation()}>
                <select aria-label={`Commission contact for ${c.clientName ?? c.orNumber ?? "commission"}`} className="h-8 max-w-[190px] rounded-md border border-border-strong bg-card px-2 text-[11.5px]" value={c.pacificCrossContactId ?? ""} onChange={(event) => assignContact(c, event.target.value)}>
                  <option value="">Assign contact…</option>
                  {c.pacificCrossContactId && !commissionContacts.some((contact) => contact.id === c.pacificCrossContactId) && <option value={c.pacificCrossContactId}>{c.pacificCrossContactName ?? "Inactive contact"} (inactive)</option>}
                  {commissionContacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
                </select>
              </span>
            ) : <span className="text-muted-foreground">{c.pacificCrossContactName ?? "Not assigned"}</span>}
          </Td>
          <Td className="text-muted-foreground">{fmtDate(c.followUpDate)}</Td>
          <Td><VoucherOriginal commission={c} /></Td>
        </Row>
      )}
    />
  );
}

function VoucherOriginal({ commission }: { commission: CommissionTrackerRow }) {
  if (!commission.canReadVoucher) return <span className="text-subtle">Restricted</span>;
  if (!commission.voucherDocumentId) return <span className="text-subtle">Original not filed</span>;
  return (
    <div className="max-w-[220px] text-[11.5px]">
      <a
        href={`/api/documents/${commission.voucherDocumentId}/download`}
        onClick={(event) => event.stopPropagation()}
        className="inline-flex items-center gap-1 break-all font-semibold text-brand-hover hover:underline"
      >
        <I.doc2 size={12} className="shrink-0" />
        {commission.voucherReference || "Voucher PDF"}
      </a>
      <span className="mt-0.5 block text-muted-foreground">Original filed · {fmtDate(commission.voucherReceivedAt)}</span>
    </div>
  );
}

/** Each row keeps its reference draft and opening pointer until filing succeeds; the caller renders the opener. */
function VoucherFilingControl({ commission, renderTrigger }: { commission: CommissionTrackerRow; renderTrigger: (openFiling: () => void) => ReactNode }) {
  const router = useRouter();
  const overlays = useOverlays();
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState(commission.voucherReference ?? "");
  const [expectedDocumentId, setExpectedDocumentId] = useState(commission.voucherDocumentId);
  const [saving, setSaving] = useState(false);
  const replacing = Boolean(commission.voucherDocumentId);
  const openFiling = () => {
    setExpectedDocumentId(commission.voucherDocumentId);
    setOpen(true);
  };

  return (
    <>
      {renderTrigger(openFiling)}
      {open && (
        <Modal
          maxWidth={520}
          onClose={() => { if (!saving) setOpen(false); }}
          footer={<Btn disabled={saving} onClick={() => setOpen(false)}>Close</Btn>}
        >
          <h3 className="text-[16px] font-bold">{replacing ? "Replace voucher" : "File voucher"}</h3>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            File the original carrier PDF. Remove its password before uploading. Filing does not record a commission payment or change financial amounts.
          </p>
          <dl className="my-4 grid grid-cols-1 gap-3 rounded-md border border-border-soft bg-surface-2 p-3 text-[12px] sm:grid-cols-2">
            {([
              ["Client", commission.clientName ?? "Not recorded"],
              ["Assigned agent", commission.assignedUserName ?? "Not recorded"],
              ["Product", commission.productName ?? "Not recorded"],
              ["Plan", commission.planName ?? "Not recorded"],
              ["Premium", commission.premiumAmount != null ? money(commission.premiumAmount, commission.premiumCurrency) : "Not recorded"],
              ["Currency", commission.premiumCurrency ?? "Not recorded"],
            ] as const).map(([name, value]) => (
              <div key={name} className="min-w-0">
                <dt className="text-subtle">{name}</dt>
                <dd className="mt-0.5 break-words font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mb-4 text-[12px]">
            <span className="font-semibold">Commission estimate</span>
            <span className="ml-2 font-mono">{commission.estimatedAmount != null ? money(commission.estimatedAmount, commission.currency ?? commission.premiumCurrency) : "Not recorded"}</span>
            {commission.estimatedAmount != null ? <CommissionBreakdownToggle commission={commission} /> : <CommissionRatePending commission={commission} />}
          </div>
          <div className="mb-4 rounded-md border border-border-soft p-3">
            <p className="mb-1 text-[12px] font-semibold">Current original</p>
            <VoucherOriginal commission={commission} />
            {commission.voucherDocumentId && (
              <p className="mt-1 break-all text-[11.5px] text-muted-foreground">{commission.voucherFileName ?? "Voucher PDF"}</p>
            )}
            {replacing && <p className="mt-2 text-[11.5px] text-muted-foreground">The previous original stays in the filing history when replaced.</p>}
          </div>
          <label className="mb-4 block text-[12px] font-semibold">
            Carrier voucher number <span className="font-normal text-subtle">(optional)</span>
            <input
              value={reference}
              disabled={saving}
              maxLength={200}
              onChange={(event) => setReference(event.target.value)}
              className="mt-1.5 h-9 w-full rounded-md border border-border-strong bg-card px-3 text-[13px] font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/25"
            />
          </label>
          {!commission.clientId ? (
            <p role="alert" className="text-[12px] text-red">This commission has no client; voucher cannot be filed.</p>
          ) : (
            <PdfUpload
              clientId={commission.clientId}
              prompt={replacing ? "Upload replacement voucher PDF" : "Upload carrier voucher PDF"}
              disabled={saving || !commission.canFileVoucher}
              onUploaded={async (path, fileName) => {
                setSaving(true);
                try {
                  const result = await fileCommissionVoucherAction({
                    commissionId: commission.id,
                    path,
                    fileName,
                    voucherReference: reference,
                    expectedDocumentId,
                  });
                  if (result.ok) {
                    setReference(result.data.voucherReference ?? "");
                    setOpen(false);
                    overlays.toast("Voucher filed", fileName);
                    router.refresh();
                  }
                  return result;
                } catch (cause) {
                  const message = cause instanceof Error ? cause.message : "Couldn’t file voucher. Try again.";
                  return { ok: false, error: message };
                } finally {
                  setSaving(false);
                }
              }}
            />
          )}
        </Modal>
      )}
    </>
  );
}

/** M8 — no stored estimate means the product's rate was still pending when the payment was verified. */
function CommissionRatePending({ commission }: { commission: CommissionTrackerRow }) {
  return (
    <span className="block max-w-[240px] whitespace-normal font-sans text-[11.5px] font-normal text-amber" onClick={(event) => event.stopPropagation()}>
      Commission rate pending{commission.productName ? ` for ${commission.productName}` : ""} — set it in{" "}
      <a href="/settings?tab=Commission%20Rates" className="font-semibold text-brand-hover hover:underline">
        Settings → Commission Rates
      </a>
      .
    </span>
  );
}


/**
 * H9c — the commission computation, shown step by step. Recomputed with the same
 * `computeCommission` the payment action stored the estimate with, so the two always agree.
 */
function CommissionBreakdownToggle({ commission }: { commission: CommissionTrackerRow }) {
  const [open, setOpen] = useState(false);
  if (commission.premiumAmount == null || commission.ratePct == null) return null;
  const b = computeCommission(commission.premiumAmount, commission.ratePct);
  const cur = commission.premiumCurrency;
  const vatPct = Math.round((1 - VAT_BASE_FACTOR) * 100);
  const whtPct = Math.round(WITHHOLDING_TAX_RATE * 100);
  const lines: [string, string, boolean?][] = [
    ["Premium", money(b.premium, cur)],
    [`Less VAT (${vatPct}%)`, `− ${money(b.vat, cur)}`],
    ["Commission base", money(b.base, cur)],
    [`× rate (${b.ratePct}%)`, money(b.gross, cur)],
    [`Less WHT (${whtPct}%)`, `− ${money(b.withholdingTax, cur)}`],
    ["Net commission", money(b.net, cur), true],
  ];
  const source = [
    commission.rateProductName,
    commission.rateBusinessType,
    commission.rateEffectiveDate ? `rate effective ${fmtDate(commission.rateEffectiveDate)}` : null,
  ].filter(Boolean).join(" · ");
  return (
    <span className="block" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="mt-0.5 font-sans text-[11px] font-semibold text-brand-hover hover:underline"
      >
        {open ? "Hide breakdown" : "Show breakdown"}
      </button>
      {open && (
        <span className="mt-1.5 block min-w-[230px] rounded-md border border-border-soft bg-surface-2 px-2.5 py-2 text-left font-sans">
          {lines.map(([label, value, strong]) => (
            <span key={label} className={`flex justify-between gap-4 text-[11.5px] ${strong ? "mt-1 border-t border-border-soft pt-1 font-semibold text-foreground" : "font-normal text-muted-foreground"}`}>
              <span>{label}</span>
              <span className="whitespace-nowrap font-mono tabular-nums">{value}</span>
            </span>
          ))}
          {source && <span className="mt-1.5 block text-[11px] font-normal text-subtle">{source}</span>}
          <span className="mt-0.5 block text-[11px] font-normal text-subtle">VAT basis is an assumption pending finance (DH16).</span>
        </span>
      )}
    </span>
  );
}
