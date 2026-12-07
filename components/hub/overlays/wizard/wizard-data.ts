import { isSelectProduct, type SelectVariant } from "@/lib/products/select-variant";
import type { RequirementSection } from "@/lib/applications/requirement-sections";

/**
 * New Client Application wizard — shared types, options and checklists
 * (see web/new-application-wizard.md).
 */

export type WizardCategory = "health" | "hmo" | "travel";

export interface WizardMember {
  /** Stable wizard-only identity, shared by preview and creation; never a display-name match. */
  requirementPersonKey?: string;
  id?: string | null;
  name: string;
  dob: string;
  rel: string;
  email: string;
  preExisting?: string;
  medicalNotes?: string;
  /**
   * Underwriting inputs for the conditional medical panels (G3). Optional because group members
   * reuse this shape and are not individually underwritten. Units follow the carrier's own form:
   * height in total inches (its "HEIGHT (ft. & in.)"), weight in pounds.
   */
  smokerStatus?: string;
  heightInches?: string;
  weightLbs?: string;
  /**
   * CET (Corporate Enrollment Template) fields — group members only, optional so
   * health dependents (which reuse this shape) are unaffected. See migration 0030.
   */
  lastName?: string;
  firstName?: string;
  middleInitial?: string;
  gender?: string;
  civilStatus?: string;
  nationality?: string;
  placeOfBirth?: string;
  /** CET coverage effective date. Distinct from the group's shared startDate/joinDate. */
  effectiveDate?: string;
  occupationGrade?: string;
  roomAndBoardPlan?: string;
  maximumBenefitLimit?: string;
  philhealthMember?: string;
  address?: string;
  mobileNumber?: string;
  landlineNumber?: string;
  beneficiaryName?: string;
  beneficiaryBirthDate?: string;
  /**
   * The rest of the beneficiary block (G4). `beneficiaryName`/`beneficiaryBirthDate` above came in
   * with the CET (G7) and are shared: for a *group* member they persist to `group_members`, for a
   * *health dependent* to `application_dependents`. The relationship is to THIS person, not to the
   * principal — the carrier form heads the dependent's block "Relationship to Dependent".
   */
  beneficiaryRelationship?: string;
  beneficiaryContact?: string;
}

export interface WizardTraveler {
  requirementPersonKey?: string;
  name: string;
  dob: string;
  nationality: string;
  gender: string;
  contact: string;
  idType: string;
  idNumber: string;
  planOptionId: string;
  beneficiaryName: string;
  beneficiaryDob: string;
  beneficiaryRelationship: string;
  beneficiaryContact: string;
}

export interface ChecklistItem {
  requirementKey?: string;
  name: string;
  documentName?: string;
  /** Whose document it is, shown as its own line under the document name. */
  appliesTo?: string | null;
  section?: RequirementSection | null;
  cond: string | null;
  checked: boolean;
  status: string;
  /** False keeps a forthcoming/conditional item out of the current missing-document count. */
  isRequired?: boolean;
  /** BC Flexi uses two sequential document gates rather than one flat checklist. */
  phase?: "For proposal" | "Once the group agrees";
}

export interface WizardForm {
  schemaVersion: 4;
  /** Application row that owns a saved wizard draft, if this is a resume. */
  draftApplicationId: string | null;
  /** Last active wizard step, persisted with a saved draft. */
  draftStep: number;
  /* Step 1 — workflow & product */
  appType: string;
  source: string;
  category: WizardCategory | "";
  productVersionId: string;
  productName: string;
  planOptionId: string;
  selectVariant: SelectVariant | "";
  clientMode: "new" | "existing";
  existingClientId: string | null;
  existingClientName: string;
  assignedUserId: string;
  priority: string;
  /* Convert-from-lead hand-off (same record, no duplicate) */
  convertClientId: string | null;
  convertClientName: string | null;
  /* Step 2 — client / company info */
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  mobile: string;
  channels: string[];
  dob: string;
  gender: string;
  civil: string;
  nationality: string;
  address: string;
  occupation: string;
  notes: string;
  companyName: string;
  companyContact: string;
  memberCount: string;
  members: WizardMember[];
  healthDependents: WizardMember[];
  /* Step 3 — product specifics */
  /** Discovery headcount preference, stored on the unified client record. */
  familySize: string;
  /** Discovery room/benefit preference, distinct from the selected catalog plan option. */
  coverageTier: string;
  coverage: string;
  startDate: string;
  dependents: string;
  /**
   * "Existing Pacific Cross client?" — about *our* relationship with them. Form-only: there is no
   * column for it and no server code reads it, so it survives only inside a draft's `wizardState`
   * blob. Deliberately NOT the first-layer question below, which is about the *other* insurer.
   */
  existingPC: string;
  preExisting: string;
  medicalNotes: string;
  /**
   * Principal applicant's underwriting inputs. Pacific Cross keys three conditional medical panels
   * off these — see `medicalRequirementDocumentsFor`. Dependents carry their own on `WizardMember`.
   */
  smokerStatus: string;
  heightInches: string;
  weightLbs: string;
  /**
   * Principal applicant's nominated beneficiary (G4). Pacific Cross requires a valid ID for the
   * beneficiary as well as the insured, so this is the person that requirement attaches to.
   * Dependents carry their own on `WizardMember` — the carrier form gives each its own block.
   */
  beneficiaryName: string;
  beneficiaryBirthDate: string;
  beneficiaryRelationship: string;
  beneficiaryContact: string;
  remoteSale: boolean;
  /**
   * First-layer coverage — the plan a second-layer product sits on top of. Pacific Cross requires
   * this declared for FlexiShield: name of the existing HMO, type/name of plan, maximum benefit
   * limit, effective and expiry date. The MBL is the figure the whole product turns on, since
   * FlexiShield pays once the first layer is exhausted.
   *
   * Persisted to `external_coverage` (table predates this and was previously unused), not to the
   * application — the cover belongs to the client and outlives any one application. `claims` already
   * reads the same figure as `hmo_mbl_amount`; capturing it here is what stops it being re-keyed at
   * claim time.
   */
  firstLayerType: string;
  firstLayerProvider: string;
  firstLayerPlan: string;
  firstLayerMbl: string;
  firstLayerEffective: string;
  firstLayerExpiry: string;
  payFreq: string;
  premium: string;
  passport: string;
  destination: string;
  departure: string;
  returnDate: string;
  travelPurpose: string;
  itinerary: string;
  applicantIsTraveler: boolean;
  travelers: WizardTraveler[];
  paymentChannelId: string;
  portalPaymentStatus: string;
  portalPaymentReference: string;
  portalPaymentAmount: string;
  portalProcessingStatus: string;
  /* Step 4 — requirements */
  checklist: ChecklistItem[];
  /* Step 5 — communication & follow-up */
  sendEmail: boolean;
  emailTemplate: string;
  emailToRecipients: string[];
  emailCcRecipients: string[];
  emailSubject: string;
  emailBody: string;
  /**
   * Carrier-library asset staged for the email reviewed after Create. Lives on the form rather than
   * in Step 5's own state because Step 5 unmounts whenever the wizard changes step, and because a
   * saved draft resumes it. The post-create review composer re-validates it before anything is sent.
   */
  emailLibraryDocumentId: string;
  /** Optional extras. Separate from the required asset above. */
  emailOptionalLibraryDocumentIds: string[];
  createTask: boolean;
  followDate: string;
  internalNote: string;
  /* Step 6 — review */
  status: string;
}

export const WIZ_STEPS = [
  { n: 1, label: "Client type & setup" },
  { n: 2, label: "Client information" },
  { n: 3, label: "Product details" },
  { n: 4, label: "Requirements" },
  { n: 5, label: "Communication" },
  { n: 6, label: "Review & create" },
] as const;

/** Travel's two screens (H6b / DH11): everything Eman collects on one, then review & create. */
export const WIZ_TRAVEL_STEPS = [
  { n: 1, label: "Client, trip & requirements" },
  { n: 2, label: "Review & create" },
] as const;

/**
 * The application type that keeps a record a Lead.
 *
 * It is not just a label: the wizard derives `status = "Lead"` from it, which the server reads as
 * `startsApplication === false` — so a save with this type creates the application but does not
 * convert. It is the default when starting from a lead, so it is named as a constant rather than
 * repeated as a string across the four places that check for it.
 */
export const INQUIRY_APP_TYPE = "Inquiry Only (Lead)";

/** Pre-rename spelling, still recognised so a draft saved before the rename resumes correctly. */
const LEGACY_INQUIRY_APP_TYPE = "Inquiry / Lead Only";

export const isInquiryAppType = (appType: string | null | undefined): boolean =>
  appType === INQUIRY_APP_TYPE || appType === LEGACY_INQUIRY_APP_TYPE;

/** Map a persisted draft's app type onto the current spelling. */
export const normaliseAppType = (appType: string): string =>
  appType === LEGACY_INQUIRY_APP_TYPE ? INQUIRY_APP_TYPE : appType;

export const WIZ_OPTS = {
  appType: [
    "New Insurance Application",
    "Additional Product (Existing Client)",
    "Renewal Application",
    INQUIRY_APP_TYPE,
  ],
  sources: [
    "Referral",
    "Personal network",
    "Business network",
    "Existing client",
    "Website",
    "Social media",
    "Other",
  ],
  priority: ["Normal", "Urgent", "VIP"],
  channels: ["Email", "WhatsApp", "Viber", "Phone", "iMessage"],
  gender: ["", "Female", "Male", "Prefer not to say"],
  civil: ["", "Single", "Married", "Widowed", "Separated"],
  coverage: ["Individual", "Family"],
  payFreq: ["", "Annual", "Semi-annual", "Deferred Credit Card"],
  relationship: ["Employee", "Principal", "Dependent", "Other"],
  travelPurpose: ["", "Leisure", "Business", "Family visit", "Other"],
  statuses: ["Lead", "Applicant", "Pending Requirements", "Submitted to Pacific Cross", "Awaiting Payment"],
} as const;

/** Product name → wizard category. */
export function categoryForProduct(name: string, productCategory?: string | null): WizardCategory {
  if (productCategory === "Travel Insurance" || /travel/i.test(name)) return "travel";
  if (productCategory === "Group Medical" || /\bhmo\b|\bgroup\b/i.test(name)) return "hmo";
  return "health";
}

/**
 * FlexiShield is a second-layer product (catalog category `Second-Layer Medical`) that correctly
 * shares the "health" wizard category with Select/Blue Royale — same client flow, same Step 3 form
 * — but Pacific Cross requires a different document checklist for it: no TAL/CAC conforme, plus the
 * Schedule of Benefits and Certificate of Coverage of the *first-layer* HMO (G6). Matched by name,
 * the same pattern `matchCarrierForm` already uses for the carrier-form variant
 * (`wizard-actions.ts`), so the requirement builder and the carrier-form lookup never disagree about
 * what counts as FlexiShield.
 */
export const isFlexiShieldProduct = (productName: string): boolean => /flexishield/i.test(productName);

export function emptyWizardForm(): WizardForm {
  return {
    schemaVersion: 4,
    draftApplicationId: null,
    draftStep: 1,
    appType: "",
    source: "",
    category: "",
    productVersionId: "",
    productName: "",
    planOptionId: "",
    selectVariant: "",
    clientMode: "new",
    existingClientId: null,
    existingClientName: "",
    assignedUserId: "",
    priority: "Normal",
    convertClientId: null,
    convertClientName: null,
    firstName: "",
    lastName: "",
    displayName: "",
    email: "",
    mobile: "",
    channels: [],
    dob: "",
    gender: "",
    civil: "",
    nationality: "",
    address: "",
    occupation: "",
    notes: "",
    companyName: "",
    companyContact: "",
    memberCount: "",
    members: [
      { name: "", dob: "", rel: "Principal", email: "" },
      { name: "", dob: "", rel: "Employee", email: "" },
      { name: "", dob: "", rel: "Employee", email: "" },
    ],
    healthDependents: [],
    familySize: "",
    coverageTier: "",
    coverage: "",
    startDate: "",
    dependents: "",
    existingPC: "",
    smokerStatus: "",
    heightInches: "",
    weightLbs: "",
    beneficiaryName: "",
    beneficiaryBirthDate: "",
    beneficiaryRelationship: "",
    beneficiaryContact: "",
    firstLayerType: "HMO",
    firstLayerProvider: "",
    firstLayerPlan: "",
    firstLayerMbl: "",
    firstLayerEffective: "",
    firstLayerExpiry: "",
    preExisting: "",
    medicalNotes: "",
    remoteSale: false,
    payFreq: "",
    premium: "",
    passport: "",
    destination: "",
    departure: "",
    returnDate: "",
    travelPurpose: "",
    itinerary: "",
    applicantIsTraveler: true,
    travelers: [],
    paymentChannelId: "",
    portalPaymentStatus: "Not Yet",
    portalPaymentReference: "",
    portalPaymentAmount: "",
    portalProcessingStatus: "Not Started",
    checklist: [],
    sendEmail: false,
    emailTemplate: "",
    emailToRecipients: [],
    emailCcRecipients: [],
    emailSubject: "",
    emailBody: "",
    emailLibraryDocumentId: "",
  emailOptionalLibraryDocumentIds: [],
    createTask: true,
    followDate: "",
    internalNote: "",
    status: "Applicant",
  };
}

/** A blank health-dependent row used only when discovery says more people need covering. */
export function emptyHealthDependent(): WizardMember {
  return {
    name: "",
    dob: "",
    rel: "Dependent",
    email: "",
    preExisting: "Unknown",
    medicalNotes: "",
  };
}

/**
 * Apply the discovery headcount once when a wizard is first initialized or resumed.
 *
 * `familySize` includes the principal, so a family of four suggests three dependent rows. Existing
 * rows (including partially completed and intentionally blank rows) are retained byte-for-byte;
 * only missing slots are appended. Callers deliberately do not run this on every edit/render.
 */
export function initialiseFamilySizeSuggestion(form: WizardForm): WizardForm {
  const familySize = Number(form.familySize);
  if (!Number.isInteger(familySize) || familySize <= 1) return form;
  const missingSlots = Math.max(0, familySize - 1 - form.healthDependents.length);
  return {
    ...form,
    coverage: form.coverage || "Family",
    healthDependents:
      missingSlots > 0
        ? [...form.healthDependents, ...Array.from({ length: missingSlots }, emptyHealthDependent)]
        : form.healthDependents,
  };
}

/** Normalize human-entered tier/plan text without turning partial matches into false positives. */
export function normalisePlanPreference(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface PlanPreferenceOption {
  id: string;
  name: string;
  coverageTier: string | null;
}

/** Return a plan only when normalized plan-name/tier matching produces exactly one candidate. */
export function uniquePlanPreferenceMatch(
  preference: string,
  plans: PlanPreferenceOption[],
): PlanPreferenceOption | null {
  const normalized = normalisePlanPreference(preference);
  if (!normalized) return null;
  const matches = plans.filter(
    (plan) =>
      normalisePlanPreference(plan.name) === normalized ||
      (!!plan.coverageTier && normalisePlanPreference(plan.coverageTier) === normalized),
  );
  return matches.length === 1 ? matches[0] : null;
}

export const SMOKER_STATUSES = ["Never", "Former", "Current"] as const;
export type SmokerStatus = (typeof SMOKER_STATUSES)[number];

/**
 * BMI thresholds driving Pacific Cross's conditional medical panels.
 *
 * **Asia-Pacific cut-offs**, which is what is normally used in the Philippines — NOT the WHO
 * international scale, where the same numbers mean different categories (overweight >= 25, Obese
 * Class I 30–34.9). The difference is not cosmetic: a 5'7" / 165 lb applicant triggers both panels
 * on this scale and neither on WHO's.
 *
 * **The carrier has not confirmed these numbers.** Eman's list names the panels ("BMI:", "Obese
 * Class 1:") but never a cut-off, and nothing in the requirement lists, the application forms or
 * `REQUIREMENTS.md` states one. A confirmation request is open with him. They live here, in one
 * place, precisely so correcting them is a one-line change rather than a hunt.
 */
export const BMI_THRESHOLDS = {
  /** At or above this, the Lipid Profile / HbA1c / Creatinine / BUN / Uric Acid / SGOT / SGPT / GGT panel applies. */
  overweight: 23,
  /** Obese Class 1 band: chest X-ray / ECG / TMST on top. */
  obeseClass1Min: 25,
  obeseClass1Max: 29.9,
} as const;

/** Imperial BMI, from the units the carrier's own application form asks for. */
export function bmiFrom(heightInches: string | number, weightLbs: string | number): number | null {
  const h = typeof heightInches === "number" ? heightInches : parseFloat(heightInches);
  const w = typeof weightLbs === "number" ? weightLbs : parseFloat(weightLbs);
  if (!h || !w || !isFinite(h) || !isFinite(w) || h <= 0 || w <= 0) return null;
  return Math.round(((703 * w) / (h * h)) * 10) / 10;
}

/** The per-person underwriting inputs the conditional medical rules key on. */
export interface MedicalProfileInput {
  dob: string;
  preExisting?: string;
  smokerStatus?: string;
  heightInches?: string | number;
  weightLbs?: string | number;
}

/**
 * The conditional medical documents Pacific Cross requires for one insured person.
 *
 * Medical trigger rules used by the shared requirement builder (`wizard-requirements.ts`).
 * Preview and server snapshot consume the same keyed documents; labels are never identities.
 * Empty when no panel applies.
 */
/** The valid-ID line Pacific Cross wants for a nominated beneficiary, or null when none is named. */
export function beneficiaryIdDocumentFor(beneficiaryName?: string): string | null {
  return beneficiaryName && beneficiaryName.trim()
    ? `Valid government-issued ID — beneficiary ${beneficiaryName.trim()}`
    : null;
}

export function medicalRequirementDocumentsFor(person: MedicalProfileInput): { key: string; name: string }[] {
  const age = ageFromDob(person.dob);
  const senior = typeof age === "number" && age >= 71;
  const bmi = bmiFrom(person.heightInches ?? "", person.weightLbs ?? "");
  const docs: { key: string; name: string }[] = [];
  if (senior) docs.push({ key: "senior-medical", name: "Senior medical examination / physician statement" });
  if (person.preExisting === "Yes") docs.push({ key: "medical-questionnaire", name: "Medical questionnaire or supporting records" });
  if (person.smokerStatus === "Current") docs.push({ key: "chest-xray", name: "Chest X-ray taken within the last 6 months" });
  if (bmi != null && bmi >= BMI_THRESHOLDS.overweight) {
    docs.push({ key: "bmi-panel", name: "Lipid Profile, HbA1c, Creatinine, BUN, Uric Acid, SGOT, SGPT and GGT" });
  }
  if (bmi != null && bmi >= BMI_THRESHOLDS.obeseClass1Min && bmi <= BMI_THRESHOLDS.obeseClass1Max) {
    if (person.smokerStatus !== "Current") docs.push({ key: "chest-xray", name: "Chest X-ray taken within the last 6 months" });
    docs.push({ key: "ecg", name: "ECG" }, { key: "tmst", name: "TMST (treadmill stress test)" });
  }
  return docs;
}

export function ageFromDob(dob: string): number | "" {
  if (!dob) return "";
  const d = new Date(dob);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  return a >= 0 && a < 130 ? a : "";
}

export function daysBetween(a: string, b: string): number | "" {
  if (!a || !b) return "";
  const diff = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
  return diff >= 0 ? diff : "";
}

/** Numeric parse for currency inputs (strips separators). */
export const parseAmount = (v: string): number | null => {
  const n = Number(v.replace(/[^0-9]/g, ""));
  return v && !isNaN(n) && n > 0 ? n : null;
};

/* ---------- Section completeness (form polish, 2026-10-06) ---------- */

/**
 * Per-group completeness for the wizard's section cards: neutral until a group's required inputs
 * are filled, green when complete, amber when something is filled in but wrong. Derived from the
 * same fields as the Create blockers in new-application.tsx so the two never disagree.
 */
export type SectionStatus = "todo" | "done" | "attention";
export type SectionKey =
  | "workflow"
  | "product"
  | "client"
  | "name"
  | "contact"
  | "plan"
  | "trip"
  | "travelers"
  | "group";

export interface SectionState {
  status: SectionStatus;
  label: string;
}

const neededLabel = (missing: number): SectionState =>
  missing === 0 ? { status: "done", label: "Complete" } : { status: "todo", label: `${missing} needed` };

export function sectionStatus(f: WizardForm, key: SectionKey): SectionState {
  const linked = !!(f.existingClientId || f.convertClientId);
  switch (key) {
    case "workflow":
      return neededLabel([f.appType, f.source].filter((value) => !value).length);
    case "product":
      return neededLabel(f.productVersionId ? 0 : 1);
    case "client":
      if (f.clientMode === "existing" && !linked) return { status: "todo", label: "Pick a client" };
      return linked ? { status: "done", label: "Linked" } : { status: "todo", label: "New client" };
    case "name":
      if (linked) return { status: "done", label: "Linked" };
      return neededLabel(f.category === "hmo" ? (f.companyName ? 0 : 1) : [f.firstName, f.lastName].filter((value) => !value.trim()).length);
    case "contact":
      if (linked) return { status: "done", label: "Linked" };
      return neededLabel(f.email || f.mobile ? 0 : 1);
    case "plan":
      return neededLabel([f.planOptionId, f.coverage, isSelectProduct(f.productName) ? f.selectVariant : true].filter((value) => !value).length);
    case "trip": {
      if (f.departure && f.returnDate && f.returnDate < f.departure) {
        return { status: "attention", label: "Return is before departure" };
      }
      return neededLabel([f.destination, f.departure, f.returnDate].filter((value) => !value?.trim()).length);
    }
    case "travelers": {
      const named = f.travelers.filter((traveler) => traveler.name.trim()).length;
      return named ? { status: "done", label: `${named} traveler${named === 1 ? "" : "s"}` } : { status: "todo", label: "Add a traveler" };
    }
    case "group": {
      const members = f.members.filter((member) => member.name.trim()).length;
      return members >= 3 ? { status: "done", label: `${members} members` } : { status: "todo", label: `${members} of 3 members` };
    }
  }
}
