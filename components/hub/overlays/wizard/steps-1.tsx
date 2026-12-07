"use client";

import Link from "next/link";
import { Fragment, useState } from "react";

import type { ProductOption } from "@/app/(app)/policies/actions";
import { isSelectProduct, plansForSelectVariant } from "@/lib/products/select-variant";
import type { AssignableUser } from "@/app/(app)/tasks/actions";
import { cn } from "@/lib/utils";
import { I } from "../../icons";
import { AREA, Avatar, Field, INPUT } from "../../primitives";
import { ClientPicker, type PickedClient } from "../client-picker";
import { useBlockerFlag } from "../still-needed";
import {
  ageFromDob,
  categoryForProduct,
  sectionStatus,
  uniquePlanPreferenceMatch,
  WIZ_OPTS,
  type SectionState,
  type WizardForm,
} from "./wizard-data";

/** Wizard steps 1–2. */

export interface StepProps {
  f: WizardForm;
  set: (patch: Partial<WizardForm>) => void;
  products: ProductOption[];
  users: AssignableUser[];
  paymentChannels: { id: string; label: string }[];
}


export function Step1({ f, set, products, users, unmatchedProduct }: StepProps & { unmatchedProduct?: string | null }) {
  const flag = useBlockerFlag();
  return (
    <div>
      <Section title="Workflow" state={sectionStatus(f, "workflow")}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Application type" required htmlFor="wiz-app-type" error={flag("wiz-app-type")}>
            <select id="wiz-app-type" className={INPUT} value={f.appType} onChange={(e) => set({ appType: e.target.value })}>
              <option value="">Select…</option>
              {WIZ_OPTS.appType.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Source" required htmlFor="wiz-source" error={flag("wiz-source")}>
            <select id="wiz-source" className={INPUT} value={f.source} onChange={(e) => set({ source: e.target.value })}>
              <option value="">Select…</option>
              {WIZ_OPTS.sources.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
        </div>
      </Section>

      <Section title="Product" state={sectionStatus(f, "product")}>
        <Field label="Product" required htmlFor="wiz-product" error={flag("wiz-product")}>
          <select
            id="wiz-product"
            className={INPUT}
            value={f.productVersionId}
            onChange={(e) => {
              const p = products.find((x) => x.productVersionId === e.target.value);
              const variant = p && isSelectProduct(p.productName) && isSelectProduct(f.productName) ? f.selectVariant : "";
              const preferredPlan = p ? uniquePlanPreferenceMatch(f.coverageTier, plansForSelectVariant(p.planOptions, p.productName, variant)) : null;
              set({
                productVersionId: e.target.value,
                productName: p?.productName ?? "",
                category: p ? categoryForProduct(p.productName, p.productCategory) : "",
                planOptionId: preferredPlan?.id ?? "",
                selectVariant: variant,
              });
            }}
          >
            <option value="">Choose a product…</option>
            {products.map((p) => (
              <option key={p.productVersionId} value={p.productVersionId}>
                {p.productName}
              </option>
            ))}
          </select>
        </Field>
        {/* The lead named an interest that isn't a sellable product, so nothing could be
            pre-selected. Say so rather than leaving an unexplained blank select. */}
        {unmatchedProduct && !f.productVersionId && (
          <div className="mt-2 rounded-md border border-amber-border bg-amber-soft px-3 py-2 text-[12px] text-amber">
            This lead’s product interest is <b>{unmatchedProduct}</b>, which isn’t in the product
            list — pick the closest match above.
          </div>
        )}
      </Section>

      <Section title={f.convertClientId ? "Lead" : "Client"} state={sectionStatus(f, "client")}>
        {/* Converting: the record is fixed, so the New/Existing chooser below would be a control
            that cannot do anything. Show what is being converted instead. */}
        {f.convertClientId && !f.draftApplicationId ? (
          <div className="flex items-center gap-3 rounded-md border border-brand/30 bg-brand-soft px-3.5 py-3">
            <Avatar name={f.convertClientName || "Lead"} size={32} />
            <div className="min-w-0 flex-1 text-[13px] font-[650]">{f.convertClientName}</div>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[11px] font-bold",
                f.status === "Lead"
                  ? "border-violet-border bg-violet-soft text-violet"
                  : "border-green-border bg-green-soft text-green",
              )}
            >
              {f.status === "Lead" ? "Stays a Lead" : "Converting"}
            </span>
          </div>
        ) : f.draftApplicationId ? (
          <div className="flex items-center gap-3 rounded-md border border-brand/30 bg-brand-soft px-3.5 py-3">
            <Avatar name={f.existingClientName || f.displayName || "Linked client"} size={32} />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-[650]">Linked lead/client</div>
              <div className="truncate text-[11.5px] text-muted-foreground">
                {f.existingClientName || f.displayName}
              </div>
            </div>
            <span className="rounded-full border border-green-border bg-green-soft px-2 py-0.5 text-[11px] font-bold text-green">
              Linked
            </span>
          </div>
        ) : (
          <>
            <Field label="New or existing client" required>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ["new", "New client"],
                    ["existing", "Existing client"],
                  ] as const
                ).map(([modeVal, title]) => (
                  <button
                    key={modeVal}
                    type="button"
                    onClick={() =>
                      set({
                        clientMode: modeVal,
                        ...(modeVal === "new"
                          ? { existingClientId: null, existingClientName: "" }
                          : // Picking "Existing client" discards anything typed — or browser-autofilled —
                            // into the hidden new-client fields, so it can't ride along onto the
                            // existing record (2026-10-06 overwrite; also enforced server-side).
                            { firstName: "", lastName: "", displayName: f.existingClientName || "", email: "", emailToRecipients: [], emailCcRecipients: [], mobile: "", dob: "", address: "", companyName: "", companyContact: "" }),
                      })
                    }
                    className={cn(
                      "flex items-start gap-2.5 rounded-md border px-3.5 py-3 text-left transition-colors",
                      f.clientMode === modeVal ? "border-brand bg-brand-soft" : "border-border-strong hover:bg-hover",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid size-4 place-items-center rounded-full border-[1.5px]",
                        f.clientMode === modeVal ? "border-brand" : "border-border-strong",
                      )}
                    >
                      {f.clientMode === modeVal && <span className="size-2 rounded-full bg-brand" />}
                    </span>
                    <span className="text-[13px] font-[650]">{title}</span>
                  </button>
                ))}
              </div>
            </Field>
            {f.clientMode === "existing" && !f.convertClientId && (
              <Field label="Search existing client" required className="mt-3" htmlFor="wiz-client-search" error={flag("wiz-client-search")}>
                <ClientPicker
                  id="wiz-client-search"
                  value={f.existingClientId ? { id: f.existingClientId, name: f.existingClientName } : null}
                  onPick={(c: PickedClient) =>
                    set({ existingClientId: c.id, existingClientName: c.name, displayName: c.name })
                  }
                  onClear={() => set({ existingClientId: null, existingClientName: "" })}
                />
              </Field>
            )}
          </>
        )}
      </Section>

      <Section title="Ownership" last>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Assigned agent" required htmlFor="wiz-assigned-agent">
            <select id="wiz-assigned-agent" className={INPUT} value={f.assignedUserId} onChange={(e) => set({ assignedUserId: e.target.value })}>
              <option value="">Me</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Application priority" htmlFor="wiz-priority">
            <select id="wiz-priority" className={INPUT} value={f.priority} onChange={(e) => set({ priority: e.target.value })}>
              {WIZ_OPTS.priority.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </Field>
        </div>
      </Section>
    </div>
  );
}

export interface LeadDetails {
  referenceNo: string | null;
  email: string | null;
  mobileNumber: string | null;
  dob: string | null;
}

/**
 * Read-only view of the lead fields `lockIdentity` hides, so a convert can be checked against the
 * record it is converting. Deliberately covers only the hidden fields — address, channels, gender,
 * civil status and occupation stay visible and editable below, and repeating them here would put
 * two different values under one label.
 */
function LeadDetailsPanel({ details, clientId }: { details: LeadDetails; clientId: string | null }) {
  const [open, setOpen] = useState(false);
  const rows: [string, string | null][] = [
    ["Reference no.", details.referenceNo],
    ["Email", details.email],
    ["Mobile", details.mobileNumber],
    ["Date of birth", details.dob],
  ];
  return (
    <div className="mb-5 rounded-md border border-border-soft bg-surface-2">
      <div className="flex items-center justify-between px-4 py-2.5">
        <span className="text-[11.5px] font-bold uppercase tracking-[0.05em] text-subtle">
          Lead details
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Hide lead details" : "Show lead details"}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-semibold text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
        >
          {open ? <I.eyeOff size={14} /> : <I.eye size={14} />}
          {open ? "Hide" : "Show"}
        </button>
      </div>
      <div className={cn("border-t border-border-soft px-4 py-3", !open && "hidden")}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
          {rows.map(([label, value]) => (
            <Fragment key={label}>
              <dt className="text-subtle">{label}</dt>
              <dd className={cn("font-medium", !value && "text-faint")}>{value || "—"}</dd>
            </Fragment>
          ))}
        </dl>
        {clientId && (
          <p className="mt-3 text-[11.5px]">
            <Link href={`/clients/${clientId}/edit`} className="font-semibold text-brand-hover hover:text-brand">
              Edit the lead →
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

export function Step2({
  f,
  set,
  linkedClientName,
  leadDetails,
}: StepProps & { linkedClientName?: string | null; leadDetails?: LeadDetails }) {
  const flag = useBlockerFlag();
  if (f.category === "hmo") {
    return (
      <div>
        <Section title="Company / group" state={sectionStatus(f, "name")} last>
          <Field label="Company / group name" required htmlFor="wiz-company-name" error={flag("wiz-company-name")}>
            <input id="wiz-company-name" autoComplete="off" className={INPUT} value={f.companyName} onChange={(e) => set({ companyName: e.target.value })} placeholder="e.g. Northwind Logistics Inc." />
          </Field>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <Field label="Company contact person" required>
              <input autoComplete="off" className={INPUT} value={f.companyContact} onChange={(e) => set({ companyContact: e.target.value })} placeholder="Full name" />
            </Field>
            <Field label="Contact number" required htmlFor="wiz-company-mobile" error={flag("wiz-company-mobile")}>
              <input id="wiz-company-mobile" autoComplete="off" className={INPUT} value={f.mobile} onChange={(e) => set({ mobile: e.target.value })} placeholder="+63 9XX XXX XXXX" />
            </Field>
            <Field label="Contact email" required>
              <input autoComplete="off" className={INPUT} type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} placeholder="hr@company.com" />
            </Field>
            <Field label="Number of members" required hint="Minimum 3 members required.">
              <input autoComplete="off" className={INPUT} type="number" min={3} value={f.memberCount} onChange={(e) => set({ memberCount: e.target.value })} placeholder="3" />
            </Field>
          </div>
          <Field label="Company address" className="mt-4">
            <textarea autoComplete="off" className={AREA} value={f.address} onChange={(e) => set({ address: e.target.value })} placeholder="Building, street, city, province" />
          </Field>
        </Section>
      </div>
    );
  }

  const linked = (f.clientMode === "existing" && f.existingClientId) || f.convertClientId;
  const resumedDraft = Boolean(f.draftApplicationId);
  const linkedName = linkedClientName ?? f.convertClientName ?? f.existingClientName;
  const lockIdentity = linked && !resumedDraft;
  const age = ageFromDob(f.dob);

  return (
    <div>
      {linked && (
        <div className="mb-5 flex items-center gap-3 rounded-md border border-border-soft bg-surface-2 px-4 py-3">
          <Avatar name={linkedName || "Client"} size={36} />
          <div className="min-w-0 flex-1 text-[14px] font-[650]">{linkedName}</div>
          <span className="inline-flex h-[22px] items-center gap-1.5 rounded-full border border-green-border bg-green-soft px-2.5 text-[11.5px] font-[650] text-green">
            <span className="size-1.5 rounded-full bg-current" />
            {resumedDraft
              ? "Linked"
              : f.convertClientId
                ? f.status === "Lead"
                  ? "Stays a Lead"
                  : "Converting"
                : "Existing"}
          </span>
        </div>
      )}
      {lockIdentity && f.convertClientId && leadDetails && (
        <LeadDetailsPanel details={leadDetails} clientId={f.convertClientId} />
      )}
      {!lockIdentity && (
        <Section title="Name" state={sectionStatus(f, "name")}>
          <div className="grid grid-cols-2 gap-4">
            <Field label="First name" required htmlFor="wiz-first-name" error={flag("wiz-first-name")}>
              <input id="wiz-first-name" autoComplete="off"
                className={INPUT}
                value={f.firstName}
                onChange={(e) => set({ firstName: e.target.value, displayName: (e.target.value + " " + f.lastName).trim() })}
              />
            </Field>
            <Field label="Last name" required htmlFor="wiz-last-name">
              <input id="wiz-last-name" autoComplete="off"
                className={INPUT}
                value={f.lastName}
                onChange={(e) => set({ lastName: e.target.value, displayName: (f.firstName + " " + e.target.value).trim() })}
              />
            </Field>
          </div>
        </Section>
      )}

      <Section title="Contact" state={sectionStatus(f, "contact")}>
        {!lockIdentity && (
          <div className="grid grid-cols-2 gap-4">
            <Field label="Email address" htmlFor="wiz-email">
              <input id="wiz-email" autoComplete="off" className={INPUT} type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} placeholder="name@email.com" />
            </Field>
            <Field label="Mobile number" required htmlFor="wiz-mobile" error={flag("wiz-mobile")}>
              <input id="wiz-mobile" autoComplete="off" className={INPUT} value={f.mobile} onChange={(e) => set({ mobile: e.target.value })} placeholder="+63 9XX XXX XXXX" />
            </Field>
          </div>
        )}
        <Field label="Preferred communication channel" className={lockIdentity ? "" : "mt-4"}>
          <div className="flex flex-wrap gap-1.5">
            {WIZ_OPTS.channels.map((c) => {
              const on = f.channels.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() =>
                    set({ channels: on ? f.channels.filter((x) => x !== c) : [...f.channels, c] })
                  }
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors",
                    on ? "border-brand bg-brand-soft text-brand-hover" : "border-border-strong text-muted-foreground hover:bg-hover",
                  )}
                >
                  {on && <I.check size={13} />}
                  {c}
                </button>
              );
            })}
          </div>
        </Field>
      </Section>

      <Section title="Personal details" last>
        <div className="grid grid-cols-3 gap-4 max-[700px]:grid-cols-2">
          {!lockIdentity && (
            <>
              <Field label="Date of birth">
                <input autoComplete="off" className={INPUT} type="date" max="9999-12-31" value={f.dob} onChange={(e) => set({ dob: e.target.value })} />
              </Field>
              <Field label="Age">
                <input autoComplete="off" className={cn(INPUT, "bg-surface-3 text-muted-foreground")} readOnly value={age !== "" ? age + " years" : ""} placeholder="—" />
              </Field>
            </>
          )}
          <Field label="Gender">
            <select className={INPUT} value={f.gender} onChange={(e) => set({ gender: e.target.value })}>
              {WIZ_OPTS.gender.map((g) => (
                <option key={g} value={g}>
                  {g || "Select…"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Civil status">
            <select className={INPUT} value={f.civil} onChange={(e) => set({ civil: e.target.value })}>
              {WIZ_OPTS.civil.map((c) => (
                <option key={c} value={c}>
                  {c || "Select…"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Occupation">
            <input autoComplete="off" className={INPUT} value={f.occupation} onChange={(e) => set({ occupation: e.target.value })} />
          </Field>
        </div>
        <Field label="Address" className="mt-4">
          <textarea autoComplete="off" className={AREA} value={f.address} onChange={(e) => set({ address: e.target.value })} placeholder="Unit, street, barangay, city, province" />
        </Field>
        <Field label="Notes" className="mt-4">
          <textarea autoComplete="off" className={AREA} value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Discovery notes and client context" />
        </Field>
      </Section>
    </div>
  );
}

/**
 * A wizard input group: a bordered card with a title and, for groups with required inputs, a
 * completeness indicator — neutral until complete, green when done, amber when something filled in
 * is wrong. The border carries the same tone as the dot so a scan down the form reads at a glance.
 * A section whose `id` is a flagged "Still needed" target turns amber too.
 */
export function Section({
  id,
  title,
  state,
  children,
}: {
  /** DOM id, so a "Still needed" chip can jump to the section. */
  id?: string;
  title: string;
  /** From `sectionStatus(f, key)`; omit for optional or informational groups. */
  state?: SectionState;
  children: React.ReactNode;
  /** Kept for call-site compatibility; spacing now comes from the card stack. */
  last?: boolean;
}) {
  const flagged = useBlockerFlag()(id ?? "");
  const tone = flagged ? "attention" : state?.status;
  const label = state?.label ?? flagged;
  return (
    <section
      id={id}
      className={cn(
        "mb-4 rounded-lg border bg-card last:mb-0",
        tone === "done" ? "border-green-border" : tone === "attention" ? "border-amber-border" : tone === "todo" ? "border-border" : "border-border-soft",
      )}
    >
      <header className="flex items-center gap-2 border-b border-border-soft px-4 py-2.5">
        {tone && (
          <span
            aria-hidden
            className={cn(
              "grid size-4 shrink-0 place-items-center rounded-full",
              tone === "done" ? "bg-green text-white" : tone === "attention" ? "bg-amber text-white" : "border-[1.5px] border-faint",
            )}
          >
            {tone === "done" && <I.check size={10} strokeWidth={3} />}
            {tone === "attention" && <span className="text-[11px] font-bold leading-none">!</span>}
          </span>
        )}
        <h3 className="flex-1 text-[11.5px] font-bold uppercase tracking-[0.07em] text-subtle">{title}</h3>
        {label && (
          <span
            className={cn(
              "text-[11.5px] font-semibold",
              tone === "done" ? "text-green" : tone === "attention" ? "text-amber" : "text-faint",
            )}
          >
            {label}
          </span>
        )}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}
