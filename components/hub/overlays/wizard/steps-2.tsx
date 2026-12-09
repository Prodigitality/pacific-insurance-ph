"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";

import {
  listOptionalWizardAttachmentsAction, listWizardEmailAttachmentsAction,
} from "@/app/(app)/applications/wizard-actions";
import { RequirementAttachmentPicker } from "@/components/documents/requirement-attachment-picker";
import { EmailRecipientFields } from "@/components/email/email-recipients";
import type { RequirementAttachmentSelection } from "@/lib/documents/requirement-attachment.types";
import type { LibraryDocument } from "@/lib/repositories/document-library/document-library.entity";
import type { EmailTemplate } from "@/lib/repositories/templates/email-template.entity";
import { fillTemplate } from "@/lib/templates/merge";
import { cn } from "@/lib/utils";
import { SENDER_MAILBOX } from "@/lib/communications/outbound-email.types";
import { isSelectProduct, plansForSelectVariant, planLimitDescription, SELECT_VARIANTS, selectLimitBasis, type SelectVariant } from "@/lib/products/select-variant";
import { groupRequirementSections, requirementLabel, requirementSection } from "@/lib/applications/requirement-sections";
import { I } from "../../icons";
import { AREA, Field, INPUT } from "../../primitives";
import { templateNeedsLibraryAttachment } from "../library-attachment-picker";
import { OptionalLibraryAttachments } from "../optional-library-attachments";
import { useBlockerFlag } from "../still-needed";
import { Section, type StepProps } from "./steps-1";
import { EXTERNAL_COVERAGE_TYPES } from "@/lib/repositories/external-coverage/external-coverage.entity";
import {
  ageFromDob,
  bmiFrom,
  BMI_THRESHOLDS,
  daysBetween,
  INQUIRY_APP_TYPE,
  isInquiryAppType,
  isFlexiShieldProduct,
  SMOKER_STATUSES,
  sectionStatus,
  uniquePlanPreferenceMatch,
  WIZ_OPTS,
  type WizardForm,
  type WizardMember,
} from "./wizard-data";

/** Wizard steps 3–6. */


function YesNo({
  value,
  onChange,
  unknown,
}: {
  value: string;
  onChange: (v: string) => void;
  unknown?: boolean;
}) {
  const opts = unknown ? ["Yes", "No", "Unknown"] : ["Yes", "No"];
  return (
    <div className="flex gap-1.5">
      {opts.map((o) => (
        <button
          key={o}
          type="button"
          onClick={() => onChange(o)}
          className={cn(
            "h-9 flex-1 rounded-md border text-[12.5px] font-semibold transition-colors",
            value === o
              ? o === "Yes"
                ? "border-brand bg-brand-soft text-brand-hover"
                : o === "No"
                  ? "border-red bg-red-soft text-red"
                  : "border-amber-border bg-amber-soft text-amber"
              : "border-border-strong text-muted-foreground hover:bg-hover",
          )}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------- Step 3 ------------------------------- */
export function Step3({ f, set, products, paymentChannels }: StepProps) {
  if (!f.category)
    return (
      <div className="flex gap-2.5 rounded-md border border-amber-border bg-amber-soft p-3.5 text-[13px]">
        <I.alertTri size={16} className="mt-0.5 shrink-0 text-amber" />
        Select a product in Step 1 to configure product-specific details.
      </div>
    );
  if (f.category === "hmo") return <Step3Group f={f} set={set} />;
  if (f.category === "travel") return <Step3Travel f={f} set={set} products={products} paymentChannels={paymentChannels} />;
  return <Step3Health f={f} set={set} products={products} />;
}

/** Two boxes, one value: the carrier form asks for ft. & in., the schema stores total inches. */
function HeightInput({ value, onChange, idPrefix }: { value: string; onChange: (v: string) => void; idPrefix: string }) {
  const total = parseFloat(value);
  const feet = isFinite(total) && total > 0 ? Math.floor(total / 12) : "";
  const inches = isFinite(total) && total > 0 ? Math.round(total % 12) : "";
  const push = (nextFeet: number | string, nextInches: number | string) => {
    const ft = parseFloat(String(nextFeet)) || 0;
    const inch = parseFloat(String(nextInches)) || 0;
    const sum = ft * 12 + inch;
    onChange(sum > 0 ? String(sum) : "");
  };
  return (
    <div className="flex items-center gap-1.5">
      <input aria-label={`${idPrefix} height feet`} className={INPUT} value={feet} onChange={(e) => push(e.target.value, inches)} placeholder="ft" inputMode="numeric" />
      <input aria-label={`${idPrefix} height inches`} className={INPUT} value={inches} onChange={(e) => push(feet, e.target.value)} placeholder="in" inputMode="numeric" />
    </div>
  );
}

/**
 * Shows the computed BMI and which panels it triggers, so staff can see why the checklist grew.
 * The thresholds are Asia-Pacific and unconfirmed by the carrier — see `BMI_THRESHOLDS`.
 */
function BmiReadout({ heightInches, weightLbs }: { heightInches: string; weightLbs: string }) {
  const bmi = bmiFrom(heightInches, weightLbs);
  if (bmi == null) return <div />;
  const obese = bmi >= BMI_THRESHOLDS.obeseClass1Min && bmi <= BMI_THRESHOLDS.obeseClass1Max;
  const over = bmi >= BMI_THRESHOLDS.overweight;
  return (
    <div className="self-end rounded-md border border-border-soft bg-surface-2 px-3 py-2.5 text-[12.5px]">
      <b>BMI {bmi}</b>
      {obese ? " · Obese Class 1 — adds chest X-ray, ECG and TMST" : over ? " · adds the lipid/HbA1c blood panel" : " · no extra panel"}
    </div>
  );
}

function Step3Health({ f, set, products }: Pick<StepProps, "f" | "set" | "products">) {
  const flag = useBlockerFlag();
  const allPlans = products.find((product) => product.productVersionId === f.productVersionId)?.planOptions ?? [];
  const plans = plansForSelectVariant(allPlans, f.productName, f.selectVariant);
  const selectedPlan = plans.find((plan) => plan.id === f.planOptionId);
  // H1a: the tier choices are the selected product's catalog tiers, so a pick can resolve the plan.
  const tiers = [...new Set(plans.map((plan) => plan.coverageTier).filter((tier): tier is string => !!tier))];
  const chooseTier = (coverageTier: string) => {
    const plan = !f.planOptionId && coverageTier ? uniquePlanPreferenceMatch(coverageTier, plans) : null;
    set(plan ? { coverageTier, planOptionId: plan.id } : { coverageTier });
  };
  return (
    <div>
      <Section title="Plan & coverage" state={sectionStatus(f, "plan")}>
        {isSelectProduct(f.productName) && <Field label="Select variant" required className="mb-4" htmlFor="wiz-select-variant" error={flag("wiz-select-variant")}>
          <select id="wiz-select-variant" className={INPUT} value={f.selectVariant} onChange={(e) => {
            const variant = e.target.value as SelectVariant | "";
            const compatible = plansForSelectVariant(allPlans, f.productName, variant);
            set({ selectVariant: variant, planOptionId: compatible.some((plan) => plan.id === f.planOptionId) ? f.planOptionId : "" });
          }}>
            <option value="">Choose Plus or Standard…</option>
            {SELECT_VARIANTS.map((variant) => <option key={variant}>{variant}</option>)}
          </select>
          <p className="mt-1 text-[12px] text-muted-foreground">{f.selectVariant ? selectLimitBasis(f.selectVariant) : "Choose a variant before choosing a plan; room preference never chooses the variant."}</p>
        </Field>}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Plan option" required htmlFor="wiz-plan-option" error={flag("wiz-plan-option")}>
            <select id="wiz-plan-option" className={INPUT} value={f.planOptionId} onChange={(e) => set({ planOptionId: e.target.value })}>
              <option value="">Select…</option>{plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}{plan.coverageTier ? ` · ${plan.coverageTier}` : ""}</option>)}
            </select>
            <p className="mt-1 text-[12px] text-muted-foreground">{planLimitDescription(selectedPlan)}</p>
          </Field>
          <Field label="Coverage type" required htmlFor="wiz-coverage" error={flag("wiz-coverage")}>
            <select id="wiz-coverage" className={INPUT} value={f.coverage} onChange={(e) => set({ coverage: e.target.value })}>
              <option value="">Select…</option>
              {WIZ_OPTS.coverage.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
          <Field label="Desired coverage start date" htmlFor="wiz-start-date">
            <input id="wiz-start-date" className={INPUT} type="date" max="9999-12-31" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </Field>
          <Field label="Family size / people to cover" hint="Includes the principal applicant." htmlFor="wiz-family-size">
            <input id="wiz-family-size" className={INPUT} type="number" min={1} step={1} value={f.familySize} onChange={(e) => set({ familySize: e.target.value })} placeholder="1" />
          </Field>
          <Field label="Coverage tier / room preference" htmlFor="wiz-coverage-tier">
            <select id="wiz-coverage-tier" className={INPUT} value={f.coverageTier} onChange={(e) => chooseTier(e.target.value)}>
              <option value="">{tiers.length ? "Select…" : "Choose a product first"}</option>
              {tiers.map((tier) => <option key={tier} value={tier}>{tier}</option>)}
              {f.coverageTier && !tiers.includes(f.coverageTier) && <option value={f.coverageTier}>{f.coverageTier} (old value)</option>}
            </select>
          </Field>
        </div>
        {f.coverage === "Family" && <div className="mt-4 space-y-2"><div className="text-[12px] font-semibold">Covered dependents</div>{f.healthDependents.map((person, index) => <div key={index} className="grid grid-cols-[1.3fr_0.9fr_0.9fr_0.9fr_0.9fr_0.6fr_1.1fr_1.1fr_0.9fr_auto] gap-2 rounded-md border border-border-soft p-2"><input aria-label={`Dependent ${index + 1} name`} className={INPUT} value={person.name} onChange={(e) => set({ healthDependents: f.healthDependents.map((item, i) => i === index ? { ...item, name: e.target.value } : item) })} placeholder="Full name" /><input aria-label={`Dependent ${index + 1} birthdate`} className={INPUT} type="date" max="9999-12-31" value={person.dob} onChange={(e) => set({ healthDependents: f.healthDependents.map((item, i) => i === index ? { ...item, dob: e.target.value } : item) })} /><input aria-label={`Dependent ${index + 1} relationship`} className={INPUT} value={person.rel} onChange={(e) => set({ healthDependents: f.healthDependents.map((item, i) => i === index ? { ...item, rel: e.target.value } : item) })} placeholder="Relationship" /><select aria-label={`Dependent ${index + 1} conditions`} className={INPUT} value={person.preExisting ?? "Unknown"} onChange={(e) => set({ healthDependents: f.healthDependents.map((item, i) => i === index ? { ...item, preExisting: e.target.value } : item) })}><option>No</option><option>Yes</option><option>Unknown</option></select><select aria-label={`Dependent ${index + 1} smoker`} className={INPUT} value={person.smokerStatus ?? ""} onChange={(e) => set({ healthDependents: f.healthDependents.map((item, i) => i === index ? { ...item, smokerStatus: e.target.value } : item) })}><option value="">Smoker…</option>{SMOKER_STATUSES.map((status) => <option key={status}>{status}</option>)}</select><input aria-label={`Dependent ${index + 1} weight lbs`} className={INPUT} value={person.weightLbs ?? ""} onChange={(e) => set({ healthDependents: f.healthDependents.map((item, i) => i === index ? { ...item, weightLbs: e.target.value } : item) })} placeholder="lbs" inputMode="decimal" /><HeightInput value={person.heightInches ?? ""} onChange={(v) => set({ healthDependents: f.healthDependents.map((item, i) => i === index ? { ...item, heightInches: v } : item) })} idPrefix={`Dependent ${index + 1}`} /><input aria-label={`Dependent ${index + 1} beneficiary name`} className={INPUT} value={person.beneficiaryName ?? ""} onChange={(e) => set({ healthDependents: f.healthDependents.map((item, i) => i === index ? { ...item, beneficiaryName: e.target.value } : item) })} placeholder="Beneficiary" /><input aria-label={`Dependent ${index + 1} beneficiary relationship`} className={INPUT} value={person.beneficiaryRelationship ?? ""} onChange={(e) => set({ healthDependents: f.healthDependents.map((item, i) => i === index ? { ...item, beneficiaryRelationship: e.target.value } : item) })} placeholder="Relation" /><button type="button" aria-label={`Remove ${person.name || "dependent"}`} onClick={() => set({ healthDependents: f.healthDependents.filter((_, i) => i !== index) })} className="px-2 text-red"><I.fileMissing size={15} /></button></div>)}<button type="button" onClick={() => set({ healthDependents: [...f.healthDependents, { name: "", dob: "", rel: "Dependent", email: "", preExisting: "Unknown", medicalNotes: "" }] })} className="text-[12px] font-semibold text-brand-hover"><I.plus size={13} className="mr-1 inline" />Add dependent</button></div>}
      </Section>

      <Section title="Underwriting">
        <label className="mb-4 flex items-center gap-2 rounded-md border border-border-soft bg-surface-2 px-3 py-2.5 text-[12.5px]"><input type="checkbox" checked={f.remoteSale} onChange={(e) => set({ remoteSale: e.target.checked })} /> Remote / online sale — requires the Advisor&rsquo;s Declaration instead of the Agent&rsquo;s Attestation</label>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Existing Pacific Cross client?">
            <YesNo value={f.existingPC} onChange={(v) => set({ existingPC: v })} />
          </Field>
          <Field label="Pre-existing conditions?" required>
            <YesNo value={f.preExisting} onChange={(v) => set({ preExisting: v })} unknown />
          </Field>
        </div>

        {/* Smoker status and the BMI inputs drive Pacific Cross's three conditional medical panels
            (G3). Units match the carrier's own application form — WEIGHT (lbs.), HEIGHT (ft. & in.)
            — so staff transcribe straight across instead of converting. */}
        <div className="mt-4 grid grid-cols-2 gap-4">
          <Field label="Smoker" hint="A current smoker needs a chest X-ray from the last 6 months.">
            <select className={INPUT} value={f.smokerStatus} onChange={(e) => set({ smokerStatus: e.target.value })}>
              <option value="">Select…</option>
              {SMOKER_STATUSES.map((status) => <option key={status}>{status}</option>)}
            </select>
          </Field>
          <Field label="Weight (lbs.)">
            <input className={INPUT} value={f.weightLbs} onChange={(e) => set({ weightLbs: e.target.value })} placeholder="0" inputMode="decimal" />
          </Field>
          <Field label="Height (ft. & in.)">
            <HeightInput value={f.heightInches} onChange={(v) => set({ heightInches: v })} idPrefix="principal" />
          </Field>
          <BmiReadout heightInches={f.heightInches} weightLbs={f.weightLbs} />
        </div>

        {/* Pacific Cross requires a valid ID for the beneficiary as well as the insured, so the
            beneficiary has to exist as a person before that requirement has anyone to attach to.
            The carrier form gives the principal and each dependent their own block (G4). */}
        <div className="mt-4 rounded-md border border-border-soft bg-surface-2 p-3.5">
          <div className="mb-1 text-[12px] font-semibold">Beneficiary</div>
          <p className="mb-3 text-[12px] leading-relaxed text-muted-foreground">
            Naming a beneficiary adds a valid-ID requirement.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Beneficiary name">
              <input aria-label="Principal beneficiary name" className={INPUT} value={f.beneficiaryName} onChange={(e) => set({ beneficiaryName: e.target.value })} placeholder="Full name" />
            </Field>
            <Field label="Relationship to applicant">
              <input aria-label="Principal beneficiary relationship" className={INPUT} value={f.beneficiaryRelationship} onChange={(e) => set({ beneficiaryRelationship: e.target.value })} placeholder="e.g. Spouse" />
            </Field>
            <Field label="Beneficiary date of birth">
              <input aria-label="Principal beneficiary birth date" className={INPUT} type="date" max="9999-12-31" value={f.beneficiaryBirthDate} onChange={(e) => set({ beneficiaryBirthDate: e.target.value })} />
            </Field>
            <Field label="Beneficiary contact number">
              <input aria-label="Principal beneficiary contact" className={INPUT} value={f.beneficiaryContact} onChange={(e) => set({ beneficiaryContact: e.target.value })} placeholder="+63 9XX XXX XXXX" />
            </Field>
          </div>
        </div>

        {/* FlexiShield only: it is second-layer cover, so Pacific Cross needs the first layer
            declared — the MBL in particular, since FlexiShield pays once that limit is exhausted.
            Same product test the requirement builder and the carrier-form lookup use, so the three
            never disagree about what counts as FlexiShield. */}
        {isFlexiShieldProduct(f.productName) && (
          <div className="mt-4 rounded-md border border-border-soft bg-surface-2 p-3.5">
            <div className="mb-1 text-[12px] font-semibold">First-layer HMO coverage</div>
            <p className="mb-3 text-[12px] leading-relaxed text-muted-foreground">
              Take these from the client&rsquo;s Certificate of Coverage.
            </p>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Type of existing cover">
                <select className={INPUT} value={f.firstLayerType} onChange={(e) => set({ firstLayerType: e.target.value })}>
                  {EXTERNAL_COVERAGE_TYPES.map((type) => <option key={type}>{type}</option>)}
                </select>
              </Field>
              <Field label="Name of existing HMO">
                <input className={INPUT} value={f.firstLayerProvider} onChange={(e) => set({ firstLayerProvider: e.target.value })} placeholder="e.g. Maxicare" />
              </Field>
              <Field label="Type / name of plan">
                <input className={INPUT} value={f.firstLayerPlan} onChange={(e) => set({ firstLayerPlan: e.target.value })} placeholder="e.g. Prima Gold" />
              </Field>
              <Field label="Maximum benefit limit (₱)">
                <input className={INPUT} value={f.firstLayerMbl} onChange={(e) => set({ firstLayerMbl: e.target.value })} placeholder="0.00" inputMode="decimal" />
              </Field>
              <Field label="Effective date">
                <input className={INPUT} type="date" max="9999-12-31" value={f.firstLayerEffective} onChange={(e) => set({ firstLayerEffective: e.target.value })} />
              </Field>
              <Field label="Expiry date">
                <input className={INPUT} type="date" max="9999-12-31" value={f.firstLayerExpiry} onChange={(e) => set({ firstLayerExpiry: e.target.value })} />
              </Field>
            </div>
          </div>
        )}
        {f.preExisting === "Yes" && (
          <Field label="Medical notes" required className="mt-4">
            <textarea className={AREA} value={f.medicalNotes} onChange={(e) => set({ medicalNotes: e.target.value })} placeholder="Describe condition(s), treatment history, and current status" />
          </Field>
        )}
      </Section>

      <Section title="Commercials" last>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Preferred payment frequency">
            <select className={INPUT} value={f.payFreq} onChange={(e) => set({ payFreq: e.target.value })}>
              {WIZ_OPTS.payFreq.map((p) => (
                <option key={p} value={p}>
                  {p || "Select…"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Estimated premium (₱)">
            <input className={INPUT} inputMode="numeric" value={f.premium} onChange={(e) => set({ premium: e.target.value.replace(/[^0-9,]/g, "") })} placeholder="0" />
          </Field>
        </div>
      </Section>
    </div>
  );
}

/** CET (Corporate Enrollment Template) fields beyond name/DOB/role — see migration 0030. */
function CetMemberFields({
  m,
  index,
  onChange,
}: {
  m: WizardMember;
  index: number;
  onChange: (patch: Partial<WizardMember>) => void;
}) {
  const field = (key: keyof WizardMember) => (m[key] as string | undefined) ?? "";
  return (
    <div className="grid grid-cols-4 gap-3 max-[900px]:grid-cols-2">
      <Field label="Last name">
        <input aria-label={`Member ${index + 1} last name`} className={INPUT} value={field("lastName")} onChange={(e) => onChange({ lastName: e.target.value })} />
      </Field>
      <Field label="First name">
        <input aria-label={`Member ${index + 1} first name`} className={INPUT} value={field("firstName")} onChange={(e) => onChange({ firstName: e.target.value })} />
      </Field>
      <Field label="M.I.">
        <input aria-label={`Member ${index + 1} middle initial`} className={INPUT} value={field("middleInitial")} onChange={(e) => onChange({ middleInitial: e.target.value })} />
      </Field>
      <Field label="Gender">
        <select aria-label={`Member ${index + 1} gender`} className={INPUT} value={field("gender")} onChange={(e) => onChange({ gender: e.target.value })}>
          {WIZ_OPTS.gender.map((g) => (
            <option key={g} value={g}>
              {g || "Select…"}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Civil status">
        <select aria-label={`Member ${index + 1} civil status`} className={INPUT} value={field("civilStatus")} onChange={(e) => onChange({ civilStatus: e.target.value })}>
          {WIZ_OPTS.civil.map((c) => (
            <option key={c} value={c}>
              {c || "Select…"}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Nationality">
        <input aria-label={`Member ${index + 1} nationality`} className={INPUT} value={field("nationality")} onChange={(e) => onChange({ nationality: e.target.value })} />
      </Field>
      <Field label="Place of birth">
        <input aria-label={`Member ${index + 1} place of birth`} className={INPUT} value={field("placeOfBirth")} onChange={(e) => onChange({ placeOfBirth: e.target.value })} />
      </Field>
      <Field label="Coverage effective date">
        <input aria-label={`Member ${index + 1} effective date`} className={INPUT} type="date" max="9999-12-31" value={field("effectiveDate")} onChange={(e) => onChange({ effectiveDate: e.target.value })} />
      </Field>
      <Field label="Occupation / grade">
        <input aria-label={`Member ${index + 1} occupation or grade`} className={INPUT} value={field("occupationGrade")} onChange={(e) => onChange({ occupationGrade: e.target.value })} />
      </Field>
      <Field label="Room & board plan">
        <input aria-label={`Member ${index + 1} room and board plan`} className={INPUT} value={field("roomAndBoardPlan")} onChange={(e) => onChange({ roomAndBoardPlan: e.target.value })} />
      </Field>
      <Field label="Maximum benefit limit (₱)">
        <input aria-label={`Member ${index + 1} maximum benefit limit`} className={INPUT} inputMode="numeric" value={field("maximumBenefitLimit")} onChange={(e) => onChange({ maximumBenefitLimit: e.target.value.replace(/[^0-9,]/g, "") })} placeholder="0" />
      </Field>
      <Field label="PhilHealth member?">
        <YesNo value={field("philhealthMember")} onChange={(v) => onChange({ philhealthMember: v })} />
      </Field>
      <Field label="Email" className="col-span-2">
        <input aria-label={`Member ${index + 1} email`} className={INPUT} type="email" value={m.email} onChange={(e) => onChange({ email: e.target.value })} />
      </Field>
      <Field label="Mobile number">
        <input aria-label={`Member ${index + 1} mobile number`} className={INPUT} value={field("mobileNumber")} onChange={(e) => onChange({ mobileNumber: e.target.value })} />
      </Field>
      <Field label="Landline number">
        <input aria-label={`Member ${index + 1} landline number`} className={INPUT} value={field("landlineNumber")} onChange={(e) => onChange({ landlineNumber: e.target.value })} />
      </Field>
      <Field label="Address" className="col-span-4 max-[900px]:col-span-2">
        <input aria-label={`Member ${index + 1} address`} className={INPUT} value={field("address")} onChange={(e) => onChange({ address: e.target.value })} />
      </Field>
      <Field label="Beneficiary name" className="col-span-2">
        <input aria-label={`Member ${index + 1} beneficiary name`} className={INPUT} value={field("beneficiaryName")} onChange={(e) => onChange({ beneficiaryName: e.target.value })} />
      </Field>
      <Field label="Beneficiary birth date" className="col-span-2">
        <input aria-label={`Member ${index + 1} beneficiary birth date`} className={INPUT} type="date" max="9999-12-31" value={field("beneficiaryBirthDate")} onChange={(e) => onChange({ beneficiaryBirthDate: e.target.value })} />
      </Field>
    </div>
  );
}

function Step3Group({ f, set }: { f: WizardForm; set: (p: Partial<WizardForm>) => void }) {
  const members = f.members;
  const setMember = (i: number, m: WizardMember) =>
    set({ members: members.map((x, idx) => (idx === i ? m : x)) });
  const named = members.filter((m) => m.name.trim()).length;
  const tooFew = named < 3;
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const toggleExpanded = (i: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <div>
      <Section title="Coverage & commercials">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Coverage start date">
            <input className={INPUT} type="date" max="9999-12-31" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          </Field>
          <Field label="Estimated premium (₱)">
            <input className={INPUT} inputMode="numeric" value={f.premium} onChange={(e) => set({ premium: e.target.value.replace(/[^0-9,]/g, "") })} placeholder="0" />
          </Field>
        </div>
      </Section>

      <Section id="wiz-members" title="Member list" state={sectionStatus(f, "group")} last>
        <div className={cn("mb-2 text-[12px] font-semibold", tooFew ? "text-red" : "text-brand")}>
          {named} member{named === 1 ? "" : "s"} {tooFew ? "· minimum 3" : "✓"}
        </div>
        <div className="overflow-x-auto rounded-md border border-border-soft">
          <table className="w-full min-w-[560px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-border-soft text-[11px] font-bold uppercase tracking-[0.05em] text-subtle">
                <th className="px-3 py-2">Full name</th>
                <th className="px-3 py-2">Date of birth</th>
                <th className="px-3 py-2">Age</th>
                <th className="px-3 py-2">Role</th>
                <th className="px-3 py-2" />
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {members.map((m, i) => {
                const isOpen = expanded.has(i);
                return (
                  <Fragment key={i}>
                    <tr className={cn("border-b border-border-soft", !isOpen && "last:border-0")}>
                      <td className="px-2 py-1.5">
                        <input className="h-8 w-full rounded-md border border-transparent bg-transparent px-2 text-[12.5px] outline-none focus:border-brand focus:bg-card" value={m.name} onChange={(e) => setMember(i, { ...m, name: e.target.value })} placeholder="Full name" />
                      </td>
                      <td className="w-[140px] px-2 py-1.5">
                        <input className="h-8 w-full rounded-md border border-transparent bg-transparent px-2 text-[12.5px] outline-none focus:border-brand focus:bg-card" type="date" max="9999-12-31" value={m.dob} onChange={(e) => setMember(i, { ...m, dob: e.target.value })} />
                      </td>
                      <td className="w-[44px] px-3 py-1.5 tabular-nums text-muted-foreground">
                        {ageFromDob(m.dob) !== "" ? ageFromDob(m.dob) : "—"}
                      </td>
                      <td className="w-[120px] px-2 py-1.5">
                        <select className="h-8 w-full rounded-md border border-transparent bg-transparent px-1 text-[12.5px] outline-none focus:border-brand focus:bg-card" value={m.rel} onChange={(e) => setMember(i, { ...m, rel: e.target.value })}>
                          {WIZ_OPTS.relationship.map((r) => (
                            <option key={r}>{r}</option>
                          ))}
                        </select>
                      </td>
                      <td className="w-[40px] px-2 py-1.5">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-label={isOpen ? `Hide CET details for member ${i + 1}` : `Show CET details for member ${i + 1}`}
                          onClick={() => toggleExpanded(i)}
                          className="grid size-7 place-items-center rounded-md text-subtle hover:bg-hover hover:text-foreground"
                        >
                          {isOpen ? <I.eyeOff size={14} /> : <I.eye size={14} />}
                        </button>
                      </td>
                      <td className="w-[40px] px-2 py-1.5">
                        <button
                          onClick={() => {
                            set({ members: members.filter((_, idx) => idx !== i) });
                            setExpanded((prev) => {
                              const next = new Set<number>();
                              prev.forEach((idx) => {
                                if (idx < i) next.add(idx);
                                else if (idx > i) next.add(idx - 1);
                              });
                              return next;
                            });
                          }}
                          className="grid size-7 place-items-center rounded-md text-subtle hover:bg-hover hover:text-red"
                        >
                          <I.fileMissing size={14} />
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="border-b border-border-soft bg-surface-2 last:border-0">
                        <td colSpan={6} className="p-3">
                          <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.05em] text-subtle">
                            CET (Corporate Enrollment Template) details
                          </div>
                          <CetMemberFields m={m} index={i} onChange={(patch) => setMember(i, { ...m, ...patch })} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <button
          onClick={() => set({ members: [...members, { name: "", dob: "", rel: "Employee", email: "" }] })}
          className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-border-strong px-3 py-1.5 text-[12.5px] font-semibold text-muted-foreground transition-colors hover:bg-hover"
        >
          <I.plus size={14} /> Add member
        </button>
        {tooFew && (
          <div className="mt-3 flex gap-2.5 rounded-md border border-amber-border bg-amber-soft p-3.5 text-[12.5px]">
            <I.alertTri size={16} className="mt-0.5 shrink-0 text-amber" />
            <div>
              <b>Minimum 3 members required.</b> You can save a draft now, but final submission is
              blocked until at least 3 members are added.
            </div>
          </div>
        )}
      </Section>
    </div>
  );
}

function Step3Travel({ f, set, products, paymentChannels }: Pick<StepProps, "f" | "set" | "products" | "paymentChannels">) {
  const flag = useBlockerFlag();
  const days = daysBetween(f.departure, f.returnDate);
  const plans = products.find((product) => product.productVersionId === f.productVersionId)?.planOptions ?? [];
  // The applicant takes an empty leading row (e.g. left behind by a cleared client) instead of
  // becoming Traveler 2 under a blank Traveler 1.
  const addApplicant = () => {
    const applicant = { name: f.displayName || [f.firstName, f.lastName].filter(Boolean).join(" "), dob: f.dob, nationality: f.nationality, gender: f.gender, contact: f.mobile, idType: "Passport", idNumber: f.passport, planOptionId: f.planOptionId, beneficiaryName: "", beneficiaryDob: "", beneficiaryRelationship: "", beneficiaryContact: "" };
    const blankFirst = f.travelers.length === 1 && !f.travelers[0].name.trim();
    set({ travelers: blankFirst ? [applicant] : [...f.travelers, applicant] });
  };
  return (
    <div>
      <div className="mb-5 flex gap-2.5 rounded-md border border-brand/25 bg-brand-soft p-3.5 text-[12.5px] leading-relaxed">
        <I.plane size={16} className="mt-0.5 shrink-0 text-brand" />
        <div>The policy is purchased in the portal after payment.</div>
      </div>
      <Section title="Traveler">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Passport number" required>
            <input className={INPUT} value={f.passport} onChange={(e) => set({ passport: e.target.value })} placeholder="P1234567A" />
          </Field>
          <Field label="Travel purpose">
            <select className={INPUT} value={f.travelPurpose} onChange={(e) => set({ travelPurpose: e.target.value })}>
              {WIZ_OPTS.travelPurpose.map((p) => (
                <option key={p} value={p}>
                  {p || "Select…"}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Section>
      <Section id="wiz-travelers" title="Persons to be insured" state={sectionStatus(f, "travelers")}>
        <div className="mb-2 flex items-center justify-end"><button type="button" onClick={addApplicant} className="text-[12px] font-semibold text-brand-hover">Use applicant</button></div>
        <div className="space-y-2">{f.travelers.map((traveler, index) => <div key={index} className="rounded-md border border-border-soft p-3"><div className="grid grid-cols-3 gap-2"><input aria-label={`Traveler ${index + 1} name`} className={INPUT} value={traveler.name} onChange={(e) => set({ travelers: f.travelers.map((item, i) => i === index ? { ...item, name: e.target.value } : item) })} placeholder="Full name" /><input aria-label={`Traveler ${index + 1} birthdate`} className={INPUT} type="date" max="9999-12-31" value={traveler.dob} onChange={(e) => set({ travelers: f.travelers.map((item, i) => i === index ? { ...item, dob: e.target.value } : item) })} /><select aria-label={`Traveler ${index + 1} plan`} className={INPUT} value={traveler.planOptionId} onChange={(e) => set({ travelers: f.travelers.map((item, i) => i === index ? { ...item, planOptionId: e.target.value } : item) })}><option value="">Plan…</option>{plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</select><select aria-label={`Traveler ${index + 1} ID type`} className={INPUT} value={traveler.idType} onChange={(e) => set({ travelers: f.travelers.map((item, i) => i === index ? { ...item, idType: e.target.value } : item) })}><option>Passport</option><option>Government-issued ID</option></select><input aria-label={`Traveler ${index + 1} ID number`} className={INPUT} value={traveler.idNumber} onChange={(e) => set({ travelers: f.travelers.map((item, i) => i === index ? { ...item, idNumber: e.target.value } : item) })} placeholder="ID / passport number" /><input aria-label={`Traveler ${index + 1} beneficiary`} className={INPUT} value={traveler.beneficiaryName} onChange={(e) => set({ travelers: f.travelers.map((item, i) => i === index ? { ...item, beneficiaryName: e.target.value } : item) })} placeholder="Beneficiary name" /></div><button type="button" onClick={() => set({ travelers: f.travelers.filter((_, i) => i !== index) })} className="mt-2 text-[11px] font-semibold text-red">Remove traveler</button></div>)}</div>
        <button type="button" onClick={() => set({ travelers: [...f.travelers, { name: "", dob: "", nationality: "", gender: "", contact: "", idType: "Passport", idNumber: "", planOptionId: f.planOptionId, beneficiaryName: "", beneficiaryDob: "", beneficiaryRelationship: "", beneficiaryContact: "" }] })} className="mt-2 text-[12px] font-semibold text-brand-hover"><I.plus size={13} className="mr-1 inline" />Add traveler</button>
      </Section>
      <Section title="Trip" state={sectionStatus(f, "trip")}>
        <div className="grid grid-cols-3 gap-4 max-[700px]:grid-cols-1">
          <Field label="Destination country" required htmlFor="wiz-destination" error={flag("wiz-destination")}>
            <input id="wiz-destination" className={INPUT} value={f.destination} onChange={(e) => set({ destination: e.target.value })} placeholder="e.g. Japan" />
          </Field>
          <Field label="Departure date" required htmlFor="wiz-departure" error={flag("wiz-departure")}>
            <input id="wiz-departure" className={INPUT} type="date" max="9999-12-31" value={f.departure} onChange={(e) => set({ departure: e.target.value })} />
          </Field>
          <Field label="Return date" required htmlFor="wiz-return" error={flag("wiz-return")}>
            <input id="wiz-return" className={INPUT} type="date" max="9999-12-31" value={f.returnDate} onChange={(e) => set({ returnDate: e.target.value })} />
          </Field>
        </div>
        {days !== "" && (
          <div className="mt-2 text-[12.5px] text-muted-foreground">
            Travel days: <b className="text-foreground">{days}</b>
          </div>
        )}
        <Field label="Itinerary / route" className="mt-4"><textarea className={AREA} value={f.itinerary} onChange={(e) => set({ itinerary: e.target.value })} placeholder="Cities, flight route, or trip notes" /></Field>
      </Section>
      <Section title="Payment" last>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Travelers"><input className={INPUT} readOnly value={f.travelers.filter((traveler) => traveler.name.trim()).length || "—"} /></Field>
          <Field label="Quoted premium (₱)">
            <input className={INPUT} inputMode="numeric" value={f.premium} onChange={(e) => set({ premium: e.target.value.replace(/[^0-9,]/g, "") })} placeholder="0" />
          </Field>
          <Field label="Official payment channel"><select className={INPUT} value={f.paymentChannelId} onChange={(e) => set({ paymentChannelId: e.target.value })}><option value="">Select later…</option>{paymentChannels.map((channel) => <option key={channel.id} value={channel.id}>{channel.label}</option>)}</select></Field>
        </div>
      </Section>
    </div>
  );
}

/* ------------------------------- Step 4 ------------------------------- */
export function Step4({ f, clientId, selections, onSelect, disabled, loading }: StepProps & {
  clientId?: string;
  selections: Record<string, RequirementAttachmentSelection>;
  onSelect: (key: string, selection: RequirementAttachmentSelection | null) => void;
  disabled?: boolean;
  /** The product's requirement template is still being fetched. */
  loading?: boolean;
}) {
  const list = f.checklist;
  const inquiryOnly = isInquiryAppType(f.appType);
  const phases = list.reduce<{ phase: string | undefined; items: typeof list }[]>((groups, row) => {
    const group = groups.find((item) => item.phase === row.phase);
    if (group) group.items.push(row);
    else groups.push({ phase: row.phase, items: [row] });
    return groups;
  }, []);
  // Drafts saved before `documentName` was carried only have the joined label.
  const labelOf = (r: (typeof list)[number]) =>
    r.documentName ? requirementLabel({ documentName: r.documentName, appliesTo: r.appliesTo }) : { title: r.name, owner: null };
  return (
    <div>
      <p className="mb-3 text-[12px] text-muted-foreground">
        {inquiryOnly
          ? "Inquiry-only records do not create checklist rows. Choose a full application type before attaching documents."
          : "Choose a device file or an email attachment for each requirement. Selections attach only after the application is created, and are not saved with a draft. No requirement is received or verified by selecting a file here."}
      </p>
      <div className="flex flex-col gap-1.5">
        {phases.map(({ phase, items }) => (
          <Fragment key={phase ?? "default"}>
            {phase && <div className="mb-1 mt-3 flex items-center justify-between first:mt-0">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-foreground">{phase}</span>
              {phase === "Once the group agrees" && <span className="text-[11px] font-semibold text-subtle">Forthcoming · not requested yet</span>}
            </div>}
            {groupRequirementSections(items, (item) => requirementSection({ section: item.section, documentName: item.documentName ?? item.name })).map(({ section, items: sectionItems }) => (
              <Fragment key={section}>
                <h3 className="mt-3 text-[11px] font-bold uppercase tracking-wide text-subtle">{section}</h3>
                {sectionItems.map((r) => { const { title, owner } = labelOf(r); return (
                  <Fragment key={r.requirementKey ?? r.name}>
            <div
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-md border px-3.5 py-2.5",
                r.requirementKey && selections[r.requirementKey] ? "border-brand/40 bg-brand-soft/50" : "border-border-soft",
              )}
            >
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-[550]">
                {title}
                {r.cond && <span className="ml-2 text-[11px] font-semibold text-subtle">({r.cond})</span>}
                {r.isRequired === false && !r.cond && (
                  <span className="ml-2 text-[11px] font-semibold text-subtle">(not required yet)</span>
                )}
              </span>
              {owner && <span className="mt-0.5 block text-[11.5px] text-muted-foreground">{owner}</span>}
            </span>
            <span className="text-[11px] font-semibold text-muted-foreground">{r.status}</span>
            {r.requirementKey ? (
              <RequirementAttachmentPicker
                clientId={clientId}
                label={r.name}
                requirement={r.documentName ? { documentName: r.documentName, appliesTo: r.appliesTo } : undefined}
                value={selections[r.requirementKey] ?? null}
                onSelect={(selection) => onSelect(r.requirementKey!, selection)}
                disabled={disabled || inquiryOnly}
              />
            ) : <span className="text-[12px] text-muted-foreground">Loading requirement identity…</span>}
            </div>
          </Fragment>
                ); })}
              </Fragment>
            ))}
          </Fragment>
        ))}
        {list.length === 0 && loading && (
          <div className="rounded-md bg-surface-2 px-4 py-6 text-center text-[13px] text-subtle" aria-busy="true">
            Loading the requirement checklist for {f.productName || "this product"}…
          </div>
        )}
        {list.length === 0 && !loading && (
          <div className="rounded-md bg-surface-2 px-4 py-6 text-center text-[13px] text-subtle">
            Select a product in Step 1 to generate the checklist.
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------- Step 5 ------------------------------- */
export function Step5({
  f,
  set,
  templates,
  agentName,
  onRecipientValidityChange,
  recipientEditedRef,
}: StepProps & { templates: EmailTemplate[]; agentName: string; onRecipientValidityChange: (valid: boolean) => void; recipientEditedRef: { current: boolean } }) {
  // Resolves from the form, not a saved contact — the wizard has no client yet.
  const loadOptionalAttachments = useCallback(
    () => listOptionalWizardAttachmentsAction({ productName: f.productName, dob: f.dob }),
    [f.productName, f.dob],
  );

  const applyTemplate = (name: string) => {
    const t = templates.find((x) => x.name === name);
    // A staged carrier asset belongs to the template that required it — clear it on every switch,
    // the same way `EmailForm` (../send-email.tsx) does.
    if (!t) {
      set({ emailTemplate: name, emailLibraryDocumentId: "", emailOptionalLibraryDocumentIds: [] });
      return;
    }
    const ctx = {
      first_name: (f.displayName || f.companyName || "there").split(" ")[0],
      product: f.productName || "your plan",
      premium: f.premium ? "₱" + f.premium : undefined,
      agent: agentName,
    };
    set({
      emailTemplate: name,
      emailSubject: fillTemplate(t.subject, ctx),
      emailBody: fillTemplate(t.body, ctx),
      emailLibraryDocumentId: "",
      emailOptionalLibraryDocumentIds: [],
    });
  };

  return (
    <div>
      <Section title="Email to review after creating">
        <Toggle
          on={f.sendEmail}
          onToggle={() => set({ sendEmail: !f.sendEmail, ...(!f.sendEmail && !recipientEditedRef.current && !f.emailToRecipients.length && f.email ? { emailToRecipients: [f.email] } : {}) })}
          label="Compose an email from a template to review after creating"
        />
        {f.sendEmail && (
          <p className="mt-2 text-[11.5px] text-faint">
            Nothing is sent when you create. The email opens afterwards for review, and is sent from{" "}
            {SENDER_MAILBOX} only when you press Send.
          </p>
        )}
        {f.sendEmail && (
          <div className="mt-3">
            <div className="space-y-4">
              <Field label="Email template" required>
                <select className={INPUT} value={f.emailTemplate} onChange={(e) => applyTemplate(e.target.value)}>
                  <option value="">Select…</option>
                  {templates.map((t) => (
                    <option key={t.id}>{t.name}</option>
                  ))}
                </select>
              </Field>
              <div id="wiz-email-recipients"><EmailRecipientFields value={{ toRecipients: f.emailToRecipients, ccRecipients: f.emailCcRecipients }} onChange={(value) => { recipientEditedRef.current = true; set({ emailToRecipients: value.toRecipients, emailCcRecipients: value.ccRecipients }); }} onValidityChange={onRecipientValidityChange} requiredTo={[]} /></div>
            </div>
            <Field label="Subject" className="mt-4">
              <input className={INPUT} value={f.emailSubject} onChange={(e) => set({ emailSubject: e.target.value })} />
            </Field>
            <Field label="Message" className="mt-4">
              <textarea className={cn(AREA, "min-h-[130px]")} value={f.emailBody} onChange={(e) => set({ emailBody: e.target.value })} />
            </Field>
            <WizardAttachmentPicker
              templateName={f.emailTemplate}
              productName={f.productName}
              dob={f.dob}
              value={f.emailLibraryDocumentId}
              onChange={(id) => set({ emailLibraryDocumentId: id })}
            />
            <OptionalLibraryAttachments
              load={loadOptionalAttachments}
              value={f.emailOptionalLibraryDocumentIds}
              onChange={(ids) => set({ emailOptionalLibraryDocumentIds: ids })}
              exclude={f.emailLibraryDocumentId || undefined}
            />
          </div>
        )}
      </Section>

      <Section title="Follow-up task" last>
        <Toggle
          on={f.createTask}
          onToggle={() => set({ createTask: !f.createTask })}
          label="Create a follow-up task"
        />
        {f.createTask && (
          <Field label="Follow-up date" className="mt-3">
            <input className={INPUT} type="date" max="9999-12-31" value={f.followDate} onChange={(e) => set({ followDate: e.target.value })} />
          </Field>
        )}
        <Field label="Internal note" className="mt-4">
          <textarea className={AREA} value={f.internalNote} onChange={(e) => set({ internalNote: e.target.value })} />
        </Field>
      </Section>
    </div>
  );
}

/**
 * Step 5's carrier-attachment picker. Not `../library-attachment-picker`'s `LibraryAttachmentPicker`,
 * which resolves eligibility from a `clientId`: the contact this email is about may not exist until
 * Create, so this one asks against the form's product and birthdate instead. Same markup and copy,
 * so the two surfaces read identically. The post-create review composer re-validates the choice
 * against the created contact before anything is sent.
 */
function WizardAttachmentPicker({
  templateName,
  productName,
  dob,
  value,
  onChange,
}: {
  templateName: string;
  productName: string;
  dob: string;
  value: string;
  onChange: (id: string) => void;
}) {
  const [documents, setDocuments] = useState<LibraryDocument[]>([]);
  const [reason, setReason] = useState<string | null>(null);
  // Read inside the async callback only, so the lookup keys off the query inputs alone — `onChange`
  // is an inline closure here and would otherwise re-fire the effect on every render.
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });

  useEffect(() => {
    if (!templateNeedsLibraryAttachment(templateName)) return;
    let current = true;
    listWizardEmailAttachmentsAction({ templateName, productName, dob }).then((result) => {
      if (!current) return;
      const found = result.ok ? result.data.documents : [];
      setDocuments(found);
      setReason(result.ok ? result.data.reason : result.error);
      // Drop a pick the product or age band no longer makes eligible.
      if (latest.current.value && !found.some((doc) => doc.id === latest.current.value)) latest.current.onChange("");
    });
    return () => {
      current = false;
    };
  }, [templateName, productName, dob]);

  if (!templateNeedsLibraryAttachment(templateName)) return null;
  return (
    <div className="mt-4 rounded-md border border-border-soft bg-surface-2 p-3.5">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[.05em] text-subtle">
        <I.folder size={13} /> Carrier attachment <span className="text-red">*</span>
      </div>
      {reason ? (
        <div className="rounded-md border border-amber-border bg-amber-soft px-3 py-2 text-[12px] text-amber">{reason}</div>
      ) : (
        <select className="h-9 w-full rounded-md border border-border-strong bg-card px-3 text-[12.5px]" value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Select approved asset…</option>
          {documents.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.documentName} · {doc.versionLabel}{doc.variant ? ` · ${doc.variant}` : ""} · {doc.ageBand}
            </option>
          ))}
        </select>
      )}
      <p className="mt-2 text-[11.5px] text-faint">Sent as a real attachment only after you review the email and press Send.</p>
    </div>
  );
}

function Toggle({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      onClick={onToggle}
      className="flex w-full items-center justify-between rounded-md border border-border-soft bg-surface-2 px-3.5 py-2.5 text-left"
    >
      <span className="text-[13px] font-[550]">{label}</span>
      <span className={cn("relative h-[22px] w-[40px] rounded-full transition-colors", on ? "bg-brand" : "bg-border-strong")}>
        <span className={cn("absolute top-[2px] size-[18px] rounded-full bg-white shadow-sm transition-all", on ? "left-[20px]" : "left-[2px]")} />
      </span>
    </button>
  );
}

/* ------------------------------- Step 6 ------------------------------- */
export function Step6({ f, set }: StepProps) {
  const clientName = f.convertClientName ?? (f.displayName || f.companyName || f.existingClientName || "—");
  const contact = f.email || f.mobile || "—";
  const willCreate: string[] = [
    f.category === "hmo"
      ? `Company / group account — ${f.companyName || clientName}`
      : f.convertClientId
        // Only promise the conversion when it will actually happen. The server gates it on
        // `form.status !== "Lead"` (wizard-actions.ts `startsApplication`), and status is derived
        // from the application type — which defaults to the inquiry type for a convert, so
        // by default this save does NOT convert.
        ? f.status === "Lead"
          ? `Application for ${clientName} — ${clientName} stays a Lead (application type is “${f.appType || INQUIRY_APP_TYPE}”)`
          : `Lead → Applicant conversion for ${clientName} (same record)`
        : f.clientMode === "existing"
          ? `Application under ${clientName}'s existing record`
          : `Client record — ${clientName} · status ${f.status}`,
    f.category === "travel"
      ? `Travel request — ${f.destination || "trip"} · Awaiting Payment`
      : `Application record linked to ${f.productName || "product"}`,
    f.checklist.some((item) => item.phase === "Once the group agrees")
      ? `Document checklist (${f.checklist.filter((item) => item.isRequired !== false).length} required now · ${f.checklist.filter((item) => item.phase === "Once the group agrees").length} after agreement)`
      : `Document checklist (${f.checklist.length} items)`,
    `Timeline entry — application created`,
  ];
  // Not an enforcement gate: the post-create review composer blocks Send until it is chosen.
  const attachmentMissing = f.sendEmail && templateNeedsLibraryAttachment(f.emailTemplate) && !f.emailLibraryDocumentId;
  if (f.createTask) willCreate.push("Follow-up task on the board + dashboard");
  if (f.preExisting === "Yes") willCreate.push("Medical Evaluation type — records + questionnaire required");

  return (
    <div>
      <div className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
        <ReviewCard
          title={f.category === "hmo" ? "Group account" : f.convertClientId ? "Lead" : "Client"}
          icon="user"
        >
          <ReviewRow k="Name" v={clientName} />
          <ReviewRow k="Contact" v={contact} />
          {f.category !== "hmo" && <ReviewRow k="Channels" v={f.channels.join(", ") || "Not set"} />}
        </ReviewCard>
        <ReviewCard title="Product & ownership" icon="shield">
          <ReviewRow k="Product" v={f.productName || "Not set"} />
          {f.category === "health" && <ReviewRow k="Family size" v={f.familySize || "Not set"} />}
          {f.category === "health" && <ReviewRow k="Coverage preference" v={f.coverageTier || "Not set"} />}
          <ReviewRow k="Type" v={f.appType || "Not set"} />
          <ReviewRow k="Source" v={f.source || "Not set"} />
          <ReviewRow k="Priority" v={f.priority} />
        </ReviewCard>
      </div>

      <Field label="Initial application status" required className="mt-5">
        <select className={INPUT} value={f.status} onChange={(e) => set({ status: e.target.value })}>
          {WIZ_OPTS.statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>

      <div className="mt-5">
        <div className="mb-2 text-[11.5px] font-bold uppercase tracking-[0.07em] text-subtle">
          This will automatically create
        </div>
        <div className="flex flex-col gap-1.5">
          {willCreate.map((t, i) => (
            <div key={i} className="flex items-center gap-2.5 rounded-md bg-surface-2 px-3.5 py-2 text-[12.5px]">
              <I.check size={14} className="shrink-0 text-brand" />
              {t}
            </div>
          ))}
        </div>
        {f.sendEmail && (
          <div className="mt-3 flex gap-2.5 rounded-md border border-border-soft bg-surface-2 p-3.5 text-[12.5px] leading-relaxed text-muted-foreground">
            <I.mail size={16} className="mt-0.5 shrink-0" />
            <div>
              After creating, the “{f.emailTemplate || "initial email"}” email opens for review. Nothing is sent
              until you press Send.
              {attachmentMissing && (
                <> It needs an approved carrier attachment before it can be sent — choose one in <b>Step 5</b> or in the review.</>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ReviewCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon: "user" | "shield";
  children: React.ReactNode;
}) {
  const Ico = I[icon];
  return (
    <div className="rounded-md border border-border-soft bg-surface-2 p-4">
      <div className="mb-2.5 flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.05em] text-subtle">
        <Ico size={14} /> {title}
      </div>
      {children}
    </div>
  );
}

function ReviewRow({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border-soft py-1.5 text-[13px] last:border-0">
      <span className="text-subtle">{k}</span>
      <span className="text-right font-[600]">{v}</span>
    </div>
  );
}
