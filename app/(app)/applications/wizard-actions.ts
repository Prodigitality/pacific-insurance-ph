"use server";

import { revalidatePath } from "next/cache";

import {
  APPLICATION_STARTED_STAGE,
  CONVERT_READY_STAGE,
  canConvertLead,
  stagesSkippedByConvert,
} from "@/components/hub/lead-config";
import { getActor, type ActionResult } from "@/lib/actions/context";
import { PREFERRED_CHANNELS } from "@/lib/db-enums";
import { recordActivity } from "@/lib/activity/log";
import { recordAudit } from "@/lib/audit/log";
import { assertRecordAccess, getAgentScope } from "@/lib/auth/agent-scope";
import { getApplicationsRepository } from "@/lib/repositories/applications";
import { getApplicationRequirementsRepository, type RequirementPhase } from "@/lib/repositories/application-requirements";
import { getClientsRepository, type Client, type ClientUpdate } from "@/lib/repositories/clients";
import { getRequirementAttachmentsRepository } from "@/lib/repositories/requirement-attachments";
import { getCarrierWorkflowsRepository } from "@/lib/repositories/carrier-workflows";
import { getIntegrationSettingsRepository } from "@/lib/repositories/integration-settings";
import { buildDraftClientPatch, clientPreExistedDraft } from "@/lib/applications/draft-client-patch";
import {
  getDocumentLibraryRepository, LIBRARY_DOCUMENT_TYPES,
  type LibraryDocument,
} from "@/lib/repositories/document-library";
import { getExternalCoverageRepository, type ExternalCoverageType } from "@/lib/repositories/external-coverage";
import { getGroupsRepository } from "@/lib/repositories/groups";
import { getTasksRepository } from "@/lib/repositories/tasks";
import { getTravelRepository } from "@/lib/repositories/travel";
import { getPaymentsRepository } from "@/lib/repositories/payments";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/types";
import { attachmentRequirement, type RequiredLibraryType } from "@/lib/communications/email-attachments";
import { outboundEmailErrorMessage, requireEmailSender } from "@/lib/communications/outbound-email";
import type { EmailDraftSeed } from "@/lib/communications/outbound-email.types";
import { normalizeEmailRecipients } from "@/lib/communications/email-recipients";
import type { ChecklistItem, WizardForm } from "@/components/hub/overlays/wizard/wizard-data";
import { ageFromDob, categoryForProduct, emptyWizardForm, initialiseFamilySizeSuggestion, isFlexiShieldProduct, parseAmount, uniquePlanPreferenceMatch } from "@/components/hub/overlays/wizard/wizard-data";
import { healthWizardRequirements, persistedDependentSubjects, questionnaireSubject, travelWizardRequirements, type WizardRequirement } from "@/components/hub/overlays/wizard/wizard-requirements";
import type { RequirementTarget } from "@/lib/documents/requirement-attachment.types";
import { validateCatalogSelection } from "@/lib/products/catalog-selection";
import { isSelectProduct, plansForSelectVariant, resumeSelectVariant } from "@/lib/products/select-variant";
import { requirementLabelText, requirementSection } from "@/lib/applications/requirement-sections";

export type WizardMode = "draft" | "create" | "docs";

export interface WizardResult {
  clientId: string | null;
  applicationId?: string;
  travelRequestId?: string;
  /** Authoritative destinations keyed by the shared preview identity, never label/order matching. */
  requirementTargets?: Record<string, RequirementTarget>;
  /** Travel (H6b): the TravelSafe portal to open once the request exists. */
  travelPortalUrl?: string | null;
  groupId?: string;
  /**
   * Step 5's composition, bound to the created record, for staff to review and send afterwards.
   * Present only on a completing save with the email toggle on; creating never sends or logs it.
   */
  emailDraft?: EmailDraftSeed;
  /** Human summary for the toast. */
  summary: string;
}

export type AutoFilledWizardField =
  | "firstName"
  | "lastName"
  | "email"
  | "mobile"
  | "dob"
  | "address"
  | "channels"
  | "notes"
  | "assignedUserId"
  | "appType"
  | "source"
  | "productVersionId"
  | "familySize"
  | "coverageTier"
  | "payFreq";

export interface DraftResumePayload {
  form: WizardForm;
  linkedClientName: string;
  /** Fields that received a lead/default value instead of an existing draft value. */
  autoFilled: Partial<Record<AutoFilledWizardField, string>>;
  /** Immutable existing rows are authoritative on a resumed draft, including legacy snapshots. */
  requirementPreview: { applicationId: string; clientId: string; productVersionId: string | null; items: ChecklistItem[] } | null;
}

const normaliseProductName = (value: string) => value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
const hasSavedValue = (value: unknown): boolean =>
  Array.isArray(value) ? value.length > 0 : typeof value === "string" ? value.trim().length > 0 : value != null;
// Load-bearing glue: the wizard's channel vocabulary says "Email", but the
// clients.preferred_channel CHECK constraint only knows "Gmail" — translate in
// both directions so neither side ever writes the other's word.
const wizardChannel = (value: string | null) => (value === "Gmail" ? "Email" : value);
const clientChannels = new Set<string>(PREFERRED_CHANNELS);
const clientChannel = (value: string | null | undefined) => {
  const normalized = value === "Email" ? "Gmail" : value;
  return normalized && clientChannels.has(normalized) ? normalized : null;
};
const isWizardState = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const clientFamilySize = (value: string): number | null => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : null;
};

/**
 * The product-agnostic application checklist seeded by `0024_application_requirements.sql`.
 *
 * Named explicitly wherever it is looked up, because `required_document_templates` has no column
 * separating application templates from claim templates: G8's two Medical NOC checklists live in
 * the same table, also Active and also with a null `product_version_id`. "The first Active template
 * with no product" is therefore no longer a unique description.
 */
const BASELINE_TEMPLATE_NAME = "Standard new-business baseline";

type TemplateRequirementItem = {
  id: string;
  document_name: string;
  is_required: boolean;
  applies_to: string | null;
  notes: string | null;
  sort_order: number;
  sale_channel: string | null;
  phase: string | null;
};

/**
 * The configurable checklist a non-health product's application gets: the product's Active
 * template, else the named baseline, filtered to the sale channel. Shared by the server snapshot
 * and the wizard's Step 4 preview (H3a) so the two cannot drift.
 */
async function templateRequirementItems(productVersionId: string | null, remoteSale: boolean | undefined): Promise<TemplateRequirementItem[]> {
  const db = getSupabaseAdmin();
  let templateQuery = db
    .from("required_document_templates")
    .select("id")
    .eq("status", "Active")
    .limit(1);
  if (productVersionId) templateQuery = templateQuery.eq("product_version_id", productVersionId);
  // Anchored by name rather than "the first Active template with no product". This query has no
  // ordering, and since G8 there are three rows matching that looser description, two of which are
  // claim checklists — an unanchored lookup could hand an application the Medical NOC list.
  else templateQuery = templateQuery.is("product_version_id", null).eq("template_name", BASELINE_TEMPLATE_NAME);
  let { data: template, error } = await templateQuery.maybeSingle();
  if (error) throw new Error(error.message);

  if (!template && productVersionId) {
    const fallback = await db
      .from("required_document_templates")
      .select("id")
      .eq("status", "Active")
      .is("product_version_id", null)
      .eq("template_name", BASELINE_TEMPLATE_NAME)
      .maybeSingle();
    template = fallback.data;
    error = fallback.error;
  }
  if (error) throw new Error(error.message);
  if (!template) return [];

  const { data: items, error: itemsError } = await db
    .from("required_document_items")
    .select("id, document_name, is_required, applies_to, notes, sort_order, sale_channel, phase")
    .eq("requirement_template_id", template.id)
    .order("sort_order");
  if (itemsError) throw new Error(itemsError.message);

  const channel = remoteSale === undefined ? null : remoteSale ? "Remote" : "Face-to-face";
  return (items ?? []).filter((item) => !channel || !item.sale_channel || item.sale_channel === channel) as TemplateRequirementItem[];
}

/**
 * Step 4 preview for non-health products (H3a): the product's full requirement set, read from the
 * same template the server snapshots on create. Conditional items carry their condition as `cond`.
 */
export async function listProductRequirementPreviewAction(productVersionId: string, remoteSale: boolean): Promise<ChecklistItem[]> {
  await getActor();
  const items = await templateRequirementItems(productVersionId || null, remoteSale);
  return items.map((item) => ({
    requirementKey: `template:${item.id}`,
    name: item.document_name,
    documentName: item.document_name,
    section: requirementSection({ documentName: item.document_name }),
    cond: item.applies_to ?? (item.is_required ? null : "not required yet"),
    checked: false,
    status: "Pending",
    isRequired: item.is_required,
    phase: (item.phase as ChecklistItem["phase"]) ?? undefined,
  }));
}

/** Work already in flight for a client, offered as "continue" instead of starting a duplicate. */
export interface ClientOpenWork {
  drafts: { id: string; referenceNo: string | null; productName: string | null; destination: string | null; savedAt: string }[];
  travelRequests: { id: string; referenceNo: string | null; destination: string | null; departureDate: string | null; returnDate: string | null; status: string }[];
  applications: { id: string; referenceNo: string | null; productName: string | null; status: string }[];
}

const CLOSED_TRAVEL_STATUSES = new Set(["Policy Issued", "Cancelled", "Closed", "Completed"]);
const CLOSED_APPLICATION_STATUSES = new Set(["Approved", "Rejected", "Declined", "Cancelled", "Withdrawn"]);

/**
 * A picked client's open drafts, travel requests and applications (2026-10-06): the wizard shows
 * them so staff continue the existing work rather than create a second, competing record.
 * `excludeDraftId` leaves out the draft the wizard is currently editing.
 */
export async function getClientOpenWorkAction(clientId: string, excludeDraftId?: string | null): Promise<ActionResult<ClientOpenWork>> {
  await getActor();
  try {
    await assertRecordAccess("client", clientId);
    const [applications, travel] = await Promise.all([
      getApplicationsRepository().listByClient(clientId),
      getTravelRepository().listByClient(clientId),
    ]);
    const isDraft = (application: (typeof applications)[number]) => application.status === "Lead" && isWizardState(application.wizardState);
    return {
      ok: true,
      data: {
        drafts: applications
          .filter((application) => isDraft(application) && application.id !== excludeDraftId)
          .map((application) => {
            const state = application.wizardState as Partial<WizardForm>;
            return {
              id: application.id,
              referenceNo: application.referenceNo,
              productName: application.productName ?? state.productName ?? null,
              destination: state.category === "travel" ? state.destination || null : null,
              savedAt: application.updatedAt,
            };
          }),
        travelRequests: travel
          .filter((request) => !CLOSED_TRAVEL_STATUSES.has(request.status))
          .map((request) => ({
            id: request.id,
            referenceNo: request.referenceNo,
            destination: request.destination,
            departureDate: request.departureDate,
            returnDate: request.returnDate,
            status: request.status,
          })),
        applications: applications
          .filter((application) => !isDraft(application) && application.status !== "Lead" && !CLOSED_APPLICATION_STATUSES.has(application.status))
          .map((application) => ({ id: application.id, referenceNo: application.referenceNo, productName: application.productName, status: application.status })),
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn’t check the client’s open work." };
  }
}

/** What the travel screen fills — visibly — when a repeat traveler is picked (H6c / DH12). */
export interface TravelClientFill {
  clientName: string;
  traveler: { name: string; dob: string; nationality: string; gender: string; contact: string; idType: string; idNumber: string };
  /** True when the passport/nationality came from an earlier travel request, not just the client record. */
  fromPastTrip: boolean;
}

/**
 * A picked client's details for the travel screen: the client record plus their most recent
 * traveler row (passport, nationality) when they've travelled with us before. Returned for the
 * wizard to show in editable fields marked "Filled from …" — never applied silently.
 */
export async function getTravelClientFillAction(clientId: string): Promise<ActionResult<TravelClientFill>> {
  await getActor();
  try {
    await assertRecordAccess("client", clientId);
    const client = await getClientsRepository().findById(clientId);
    if (!client) return { ok: false, error: "Client not found." };
    const { data: rows, error } = await getSupabaseAdmin()
      .from("travelers")
      .select("full_name, date_of_birth, nationality, gender, contact_number, id_type, id_number, created_at, travel_requests!inner(client_id)")
      .eq("travel_requests.client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(10);
    if (error) throw new Error(error.message);
    const sameName = (name: string) => name.trim().toLowerCase() === client.fullName.trim().toLowerCase();
    const past = (rows ?? []).find((row) => sameName(row.full_name)) ?? null;
    return {
      ok: true,
      data: {
        clientName: client.fullName,
        fromPastTrip: !!past,
        traveler: {
          name: client.fullName,
          dob: client.dateOfBirth ?? past?.date_of_birth ?? "",
          nationality: past?.nationality ?? "",
          gender: client.gender ?? past?.gender ?? "",
          contact: client.mobileNumber ?? past?.contact_number ?? "",
          idType: past?.id_type ?? "Passport",
          idNumber: past?.id_number ?? "",
        },
      },
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn’t load the client’s details." };
  }
}

/** Batch-create authoritative rows with preassigned IDs while the stable key is still in scope. */
async function snapshotApplicationRequirements(
  applicationId: string,
  productVersionId: string | null,
  form: WizardForm,
  dependentSubjects: Record<string, string>,
): Promise<Record<string, RequirementTarget>> {
  const requirements = getApplicationRequirementsRepository();
  const existing = await requirements.listByApplication(applicationId);
  if (existing.length) {
    return Object.fromEntries(existing.map((row) => [
      `persisted:${row.id}`,
      { kind: "application" as const, recordId: applicationId, requirementId: row.id },
    ]));
  }
  const applicable: WizardRequirement[] = form.category === "health"
    ? healthWizardRequirements(form)
    : (await templateRequirementItems(productVersionId, form.remoteSale)).map((item) => ({
        key: `template:${item.id}`,
        requiredDocumentItemId: item.id,
        documentName: item.document_name,
        section: requirementSection({ documentName: item.document_name }),
        isRequired: item.is_required,
        appliesTo: item.applies_to,
        notes: item.notes,
        sortOrder: item.sort_order,
        phase: item.phase as RequirementPhase | null,
      }));
  const targets: Record<string, RequirementTarget> = {};
  const rows = applicable.map(({ key, ...item }) => {
    const id = crypto.randomUUID();
    targets[key] = { kind: "application", recordId: applicationId, requirementId: id };
    return { applicationId, id, ...item, medicalReviewSubject: questionnaireSubject({ key, ...item }, dependentSubjects) };
  });
  await requirements.createMany(rows);
  return targets;
}

const ageBandFor = (dob: string): "0-70" | "71-100" => {
  const age = ageFromDob(dob);
  return typeof age === "number" && age >= 71 ? "71-100" : "0-70";
};

async function matchCarrierForm(form: WizardForm, ageBand: "0-70" | "71-100" | "All Ages") {
  const variant = isFlexiShieldProduct(form.productName) ? "FlexiShield" : null;
  const docs = await getDocumentLibraryRepository().listEligible({
    productName: form.productName,
    productVersionId: form.productVersionId || undefined,
    documentTypes: ["Application Form"],
    ageBand,
    variant,
  });
  return { variant, document: docs[0] ?? null };
}

/* ------------- Step 5 initial email — carrier-attachment pickers ------------- */
/**
 * Step 5 composes an email that is only reviewed and sent after Create, from the shared Gmail
 * composer. These pickers let staff choose carrier assets up front; the composer re-validates the
 * selection against the created contact before anything is sent. Eligibility below resolves
 * against *form* values because the contact may not exist yet, and is kept identical to
 * `resolveEligibleLibraryDocuments` in `lib/communications/email-attachments.ts`.
 */

async function resolveWizardAttachments(
  documentType: RequiredLibraryType,
  productName: string,
  dob: string,
): Promise<{ documents: LibraryDocument[]; reason: string | null }> {
  if (!productName.trim())
    return { documents: [], reason: "Select a product in Step 1 before choosing a carrier asset." };
  let ageBand: "All Ages" | "0-70" | "71-100" = "All Ages";
  if (documentType === "Application Form") {
    if (!dob) return { documents: [], reason: "Add the applicant’s date of birth in Step 2 before selecting an application form." };
    const age = ageFromDob(dob);
    // Bounds-checked rather than reusing `ageBandFor`, which folds any age over 100 into `71-100`;
    // `lib/communications/email-attachments.ts` refuses it, and the two must agree on what is eligible.
    if (age === "" || age > 100) return { documents: [], reason: "No supported application-form age band matches this applicant." };
    ageBand = age <= 70 ? "0-70" : "71-100";
  }
  // Only product + type + age band — no `productVersionId` / `variant` narrowing, unlike
  // `matchCarrierForm` above, which picks the application's own carrier forms. This list must match
  // what the Contact Profile composer offers for the same person and product.
  const documents = await getDocumentLibraryRepository().listEligible({ productName, documentTypes: [documentType], ageBand });
  return {
    documents,
    reason: documents.length ? null : `No active, approved ${documentType.toLowerCase()} matches ${productName}${documentType === "Application Form" ? ` · ${ageBand}` : ""}.`,
  };
}

/**
 * Optional attachments for Step 5 — every approved asset for the product, of any
 * type, independent of the email template. The twin of
 * `resolveOptionalLibraryDocuments` in `lib/communications/email-attachments.ts`; the two surfaces must
 * keep offering the same set for the same person and product.
 */
async function resolveOptionalWizardAttachments(
  productName: string,
  dob: string,
): Promise<{ documents: LibraryDocument[]; reason: string | null }> {
  if (!productName.trim())
    return { documents: [], reason: "Select a product in Step 1 to browse the carrier library." };
  // "All Ages" narrows to All-Ages rows rather than meaning "any band", so fall back
  // to it wherever the required gate would also have refused the age.
  let ageBand: "All Ages" | "0-70" | "71-100" = "All Ages";
  if (dob) {
    const age = ageFromDob(dob);
    if (age !== "" && age >= 0 && age <= 100) ageBand = age <= 70 ? "0-70" : "71-100";
  }
  const documents = await getDocumentLibraryRepository().listEligible({
    productName, documentTypes: LIBRARY_DOCUMENT_TYPES, ageBand,
  });
  return { documents, reason: documents.length ? null : `No approved library assets match ${productName} yet.` };
}

export async function listOptionalWizardAttachmentsAction(input: {
  productName: string;
  dob: string;
}): Promise<ActionResult<{ documents: LibraryDocument[]; reason: string | null }>> {
  try {
    await requireEmailSender();
    return { ok: true, data: await resolveOptionalWizardAttachments(input.productName, input.dob) };
  } catch (e) {
    return { ok: false, error: outboundEmailErrorMessage(e) };
  }
}

/** Feeds Step 5's carrier-attachment picker. Mirrors `listEligibleLibraryDocumentsAction`. */
export async function listWizardEmailAttachmentsAction(input: {
  templateName: string;
  productName: string;
  dob: string;
}): Promise<ActionResult<{ documents: LibraryDocument[]; reason: string | null }>> {
  try {
    await requireEmailSender();
    const requirement = attachmentRequirement(input.templateName);
    if (!requirement) return { ok: true, data: { documents: [], reason: null } };
    return { ok: true, data: await resolveWizardAttachments(requirement, input.productName, input.dob) };
  } catch (e) {
    return { ok: false, error: outboundEmailErrorMessage(e) };
  }
}

async function persistHealthWorkflow(applicationId: string, clientId: string, form: WizardForm) {
  const workflows = getCarrierWorkflowsRepository();
  const dependents = await workflows.saveApplicationDependents(applicationId, clientId, form.healthDependents.map((person) => ({
    id: person.id, name: person.name, dateOfBirth: person.dob || null, relationship: person.rel || null,
    email: person.email || null, preExistingStatus: person.preExisting || "Unknown", medicalNotes: person.medicalNotes || null,
    smokerStatus: person.smokerStatus || null, heightInches: parseAmount(person.heightInches ?? ""), weightLbs: parseAmount(person.weightLbs ?? ""),
    beneficiaryName: person.beneficiaryName || null, beneficiaryBirthdate: person.beneficiaryBirthDate || null,
    beneficiaryRelation: person.beneficiaryRelationship || null, beneficiaryContact: person.beneficiaryContact || null,
  })));
  const dependentSubjects = persistedDependentSubjects(form, dependents);
  const principalName = form.displayName || [form.firstName, form.lastName].filter(Boolean).join(" ") || "Principal applicant";
  const people = [{ dependentId: null, personName: principalName, dob: form.dob }, ...dependents.map((person) => ({ dependentId: person.id, personName: person.name, dob: person.dateOfBirth ?? "" }))];
  const assignments = [];
  for (const person of people) {
    const ageBand = ageBandFor(person.dob);
    const match = await matchCarrierForm(form, ageBand);
    assignments.push({ dependentId: person.dependentId, personName: person.personName, variant: match.variant, ageBand, documentLibraryId: match.document?.id ?? null, matchStatus: match.document ? "Matched" as const : "Unavailable" as const });
  }
  await workflows.replaceApplicationCarrierForms(applicationId, assignments);
  await persistFirstLayerCoverage(clientId, form);
  return { unavailable: assignments.filter((item) => item.matchStatus === "Unavailable").length, dependentSubjects };
}

/**
 * Record the first-layer plan a second-layer product sits on top of (G5).
 *
 * Written against the client rather than the application: the cover belongs to the client and
 * outlives any one application, which is also why `external_coverage` keys on `client_id` with a
 * nullable `policy_id` — the policy does not exist yet at application time.
 * `policies.first_layer_coverage_id` closes that link once one is issued.
 *
 * Only for FlexiShield, and only when something was actually entered: the fields are optional in the
 * wizard because staff often take the MBL off the Certificate of Coverage after the client sends it,
 * and an empty shell row would be worse than no row.
 *
 * Updates the existing Active row rather than stacking a second one — a client re-applying should
 * correct their declared cover, not accumulate copies of it.
 */
async function persistFirstLayerCoverage(clientId: string, form: WizardForm) {
  if (!isFlexiShieldProduct(form.productName)) return;
  const mbl = parseAmount(form.firstLayerMbl);
  const declared =
    form.firstLayerProvider.trim() ||
    form.firstLayerPlan.trim() ||
    form.firstLayerEffective ||
    form.firstLayerExpiry ||
    mbl != null;
  if (!declared) return;

  const coverages = getExternalCoverageRepository();
  const patch = {
    coverageType: (form.firstLayerType || "HMO") as ExternalCoverageType,
    providerName: form.firstLayerProvider.trim() || null,
    planName: form.firstLayerPlan.trim() || null,
    maximumBenefitLimit: mbl,
    effectiveDate: form.firstLayerEffective || null,
    expiryDate: form.firstLayerExpiry || null,
  };
  const existing = (await coverages.listByClient(clientId)).find((item) => item.status === "Active");
  if (existing) await coverages.update(existing.id, patch);
  else await coverages.create({ clientId, ...patch });
}

/**
 * Resolve a resumable draft against its current linked lead. Saved values win;
 * a blank field inherits the lead only when the field has usable lead context.
 */
export async function getDraftResumeAction(
  applicationId: string,
): Promise<ActionResult<DraftResumePayload>> {
  const actor = await getActor();
  try {
    await assertRecordAccess("application", applicationId);
    const draft = await getApplicationsRepository().findById(applicationId);
    if (!draft || draft.status !== "Lead" || !isWizardState(draft.wizardState)) {
      return { ok: false, error: "This application draft is no longer available to continue." };
    }
    const client = await getClientsRepository().findById(draft.clientId);
    if (!client) return { ok: false, error: "The contact for this application draft no longer exists." };

    const { emailRecipient: legacyRecipient, ...savedState } = draft.wizardState;
    const saved = savedState as Partial<WizardForm>;
    const { data: productRows, error: productError } = await getSupabaseAdmin()
      .from("product_versions")
      .select("id, product:products (name, category, status), plan_options (id, plan_name, coverage_tier, plan_family, status)")
      .eq("status", "Active");
    if (productError) return { ok: false, error: productError.message };

    const matches = (productRows ?? []).filter((row) => {
      const name = (row.product as { name: string } | null)?.name;
      return row.product?.status === "Active" && !!client.productInterest && !!name &&
        (isSelectProduct(client.productInterest) ? isSelectProduct(name) : normaliseProductName(name) === normaliseProductName(client.productInterest));
    });
    const uniqueProduct = matches.length === 1
      ? { id: matches[0].id, name: (matches[0].product as { name: string }).name }
      : null;

    const autoFilled: Partial<Record<AutoFilledWizardField, string>> = {};
    const resolveDefault = <K extends AutoFilledWizardField>(key: K, fallback: WizardForm[K]) => {
      const value = saved[key];
      if (hasSavedValue(value)) return value as WizardForm[K];
      if (hasSavedValue(fallback)) autoFilled[key] = Array.isArray(fallback) ? fallback.join(", ") : String(fallback);
      return fallback;
    };

    const form = initialiseFamilySizeSuggestion({
      ...emptyWizardForm(),
      ...saved,
      schemaVersion: 4,
      draftApplicationId: draft.id,
      draftStep: typeof saved.draftStep === "number" ? saved.draftStep : 1,
      clientMode: "existing" as const,
      existingClientId: client.id,
      existingClientName: client.fullName,
      convertClientId: null,
      convertClientName: null,
      firstName: resolveDefault("firstName", client.firstName),
      lastName: resolveDefault("lastName", client.lastName),
      displayName: hasSavedValue(saved.displayName) ? saved.displayName! : client.fullName,
      email: resolveDefault("email", client.email ?? ""),
      mobile: resolveDefault("mobile", client.mobileNumber ?? ""),
      dob: resolveDefault("dob", client.dateOfBirth ?? ""),
      address: resolveDefault("address", client.address ?? ""),
      channels: resolveDefault("channels", wizardChannel(client.preferredChannel) ? [wizardChannel(client.preferredChannel)!] : []),
      notes: resolveDefault("notes", client.notes ?? ""),
      assignedUserId: resolveDefault("assignedUserId", client.assignedUserId ?? ""),
      appType: resolveDefault("appType", "New Insurance Application"),
      source: resolveDefault("source", client.leadSource ?? ""),
      familySize: resolveDefault("familySize", client.familySize != null ? String(client.familySize) : ""),
      coverageTier: resolveDefault("coverageTier", client.coverageTier ?? ""),
      // H2a: the frequency captured on Generate Proposal carries into the application.
      payFreq: resolveDefault("payFreq", client.paymentFrequency ?? ""),
      productVersionId: resolveDefault("productVersionId", uniqueProduct?.id ?? ""),
      productName: hasSavedValue(saved.productName) ? saved.productName! : uniqueProduct?.name ?? "",
      category: hasSavedValue(saved.category)
        ? (saved.productName && /flexishield/i.test(saved.productName) ? "health" : saved.category!)
        : uniqueProduct ? categoryForProduct(uniqueProduct.name, (matches[0]?.product as { category?: string | null } | null)?.category) : "",
    } satisfies WizardForm);
    const selectedVersion = (productRows ?? []).find((row) => row.id === form.productVersionId);
    if (selectedVersion?.product) {
      form.productName = selectedVersion.product.name;
      form.category = categoryForProduct(selectedVersion.product.name, selectedVersion.product.category);
    }
    let selectedFamily: string | null = null;
    if (form.planOptionId) {
      // Retired exact plans still identify an old draft's family, but are not valid new selections.
      const { data: selectedPlan, error: selectedPlanError } = await getSupabaseAdmin().from("plan_options")
        .select("plan_family, product_version_id").eq("id", form.planOptionId).maybeSingle();
      if (selectedPlanError) throw new Error(selectedPlanError.message);
      if (selectedPlan?.product_version_id === form.productVersionId) selectedFamily = selectedPlan.plan_family;
    }
    form.selectVariant = resumeSelectVariant({
      productName: selectedVersion?.product?.name ?? form.productName,
      savedVariant: saved.schemaVersion === 4 ? saved.selectVariant : undefined,
      planFamily: selectedFamily,
      legacyProductInterest: client.productInterest,
    });
    if (!form.planOptionId && form.coverageTier && selectedVersion) {
      const preferredPlan = uniquePlanPreferenceMatch(
        form.coverageTier,
        plansForSelectVariant(
          (selectedVersion.plan_options ?? []).filter((plan) => plan.status === "Active").map((plan) => ({
            id: plan.id, name: plan.plan_name, coverageTier: plan.coverage_tier, planFamily: plan.plan_family,
          })),
          form.productName, form.selectVariant,
        ),
      );
      if (preferredPlan) form.planOptionId = preferredPlan.id;
    }
    if (form.category === "travel" && form.travelers.length === 0 && Number(saved.dependents) > 0) {
      form.travelers = [{
        name: form.displayName || client.fullName, dob: form.dob, nationality: form.nationality,
        gender: form.gender, contact: form.mobile, idType: "Passport", idNumber: form.passport,
        planOptionId: form.planOptionId, beneficiaryName: "", beneficiaryDob: "",
        beneficiaryRelationship: "", beneficiaryContact: "",
      }];
    }
    // A saved empty array is an intentional edit, not a request to restore the client's address.
    form.emailToRecipients = Array.isArray(saved.emailToRecipients)
      ? saved.emailToRecipients
      : typeof legacyRecipient === "string"
        ? (legacyRecipient.trim() ? [legacyRecipient] : [])
        : (form.email ? [form.email] : []);
    form.emailCcRecipients = Array.isArray(saved.emailCcRecipients) ? saved.emailCcRecipients : [];

    const requirements = await getApplicationRequirementsRepository().listByApplication(draft.id);
    let requirementPreview: DraftResumePayload["requirementPreview"] = null;
    if (requirements.length) {
      // Drafts are intentionally not receipt targets yet. Authorize their real linked client;
      // canonical row IDs come only from listByApplication(draft.id), never browser input.
      const scope = await getRequirementAttachmentsRepository().resolveScope(actor.id, {
        type: "client",
        clientId: draft.clientId,
      });
      if (scope.clientId !== draft.clientId) return { ok: false, error: "The draft requirement does not belong to this contact." };
      requirementPreview = {
        applicationId: draft.id,
        clientId: draft.clientId,
        productVersionId: draft.productVersionId,
        items: requirements.map((row) => ({
          requirementKey: `persisted:${row.id}`,
          name: requirementLabelText(row),
          documentName: row.documentName,
          appliesTo: row.appliesTo,
          section: requirementSection(row),
          cond: row.isRequired ? null : "not required yet",
          checked: false,
          status: row.status,
          isRequired: row.isRequired,
          phase: row.phase ?? undefined,
        })),
      };
    }
    return { ok: true, data: { form, linkedClientName: client.fullName, autoFilled, requirementPreview } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to load the application draft." };
  }
}

/* ====================================================================== *
 *  createFromWizardAction — the wizard's single completing save.
 *  The numbered helpers below mirror the wizard's own section banners;
 *  they all run inside one try/catch and share a WizardCreateContext.
 * ====================================================================== */

type Actor = Awaited<ReturnType<typeof getActor>>;

/**
 * Mutable state threaded through the create pipeline. `result` is the shared
 * accumulator every section appends to; the whole pipeline runs inside one
 * `try`, so any helper may throw and the action returns the caught message.
 */
interface WizardCreateContext {
  form: WizardForm;
  mode: WizardMode;
  actor: Actor;
  startsApplication: boolean;
  resolvedClientId: string;
  clientName: string;
  resumingDraft: boolean;
  dependentSubjects?: Record<string, string>;
  result: WizardResult;
}

type ResolvedContact =
  | { ok: false; error: string }
  | {
      ok: true;
      clientId: string;
      clientName: string;
      resumingDraft: boolean;
      /** Still on the lead board; §1b hands it off on a completing save. */
      leadAwaitingHandOff: Client | null;
    };

/* ---------- 1. resolve the contact record ---------- */
async function resolveWizardContact(
  form: WizardForm,
  mode: WizardMode,
  actor: Actor,
  startsApplication: boolean,
  options?: { confirmedSkip?: boolean },
): Promise<ResolvedContact> {
  const clientsRepo = getClientsRepository();
  const applicationsRepo = getApplicationsRepository();
  let clientId: string | null = null;
  let clientName = "";
  let resumingDraft = false;
  let leadAwaitingHandOff: Client | null = null;
  const agentId = await getAgentScope();

    if (form.draftApplicationId) {
      await assertRecordAccess("application", form.draftApplicationId);
      const draft = await applicationsRepo.findById(form.draftApplicationId);
      if (!draft || draft.status !== "Lead" || !isWizardState(draft.wizardState)) {
        return { ok: false, error: "This application draft is no longer available to continue." };
      }
      if (draft.productVersionId !== (form.productVersionId || null) && (await getApplicationRequirementsRepository().listByApplication(draft.id)).length) {
        return { ok: false, error: "This draft already has a persisted checklist. Keep its original product, or start a new application for a different product; existing documents will not be reassigned." };
      }
      const existingClient = await clientsRepo.findById(draft.clientId);
      if (!existingClient) return { ok: false, error: "The contact for this application draft no longer exists." };

      // Never let a re-save rewrite a client the draft didn't create — see draft-client-patch.ts
      // (2026-10-06: hidden, browser-autofilled new-client fields renamed an existing client).
      const clientPreExisted = clientPreExistedDraft(existingClient.createdAt, draft.createdAt);
      const [hmoFirst, ...hmoRest] = (form.companyContact || form.companyName).trim().split(" ");
      const clientPatch = buildDraftClientPatch(
        existingClient,
        {
          firstName: form.category === "hmo" ? hmoFirst : form.firstName || form.displayName.split(" ")[0] || "",
          lastName: form.category === "hmo" ? hmoRest.join(" ") : form.lastName || form.displayName.split(" ").slice(1).join(" "),
          email: form.email,
          mobileNumber: form.mobile,
          dateOfBirth: form.dob,
          address: form.address,
          preferredChannel: clientChannel(form.channels[0]),
          leadSource: form.source,
          assignedUserId: agentId ?? form.assignedUserId,
          notes: form.notes,
          productInterest: form.productName,
          estPremium: parseAmount(form.premium),
          familySize: clientFamilySize(form.familySize),
          coverageTier: form.coverageTier,
          selectVariant: form.selectVariant,
        },
        { clientPreExisted },
      );
      let savedClient = existingClient;
      if (Object.keys(clientPatch).length > 0) {
        savedClient = await clientsRepo.update(draft.clientId, clientPatch);
        await recordAudit({
          actorId: actor.id,
          action: "update",
          tableName: "clients",
          recordId: draft.clientId,
          previousValue: existingClient as unknown as Json,
          newValue: savedClient as unknown as Json,
        });
      }
      clientId = draft.clientId;
      clientName = savedClient.fullName;
      resumingDraft = true;
      // The draft that opened this wizard never converted the contact, so finishing it is what
      // does. Re-saving it as a draft still leaves the record on the lead board.
      if (existingClient.lifecycleStage === "Lead") leadAwaitingHandOff = existingClient;
    }

    if (!resumingDraft && form.convertClientId) {
      // Convert-from-lead: the SAME record is used, but nothing about it changes yet — the flip to
      // Applicant happens in step 1b, and only for a completing save.
      await assertRecordAccess("client", form.convertClientId);
      const lead = await clientsRepo.findById(form.convertClientId);
      if (!lead) return { ok: false, error: "The lead being converted no longer exists." };
      // Converting is the Product-Selected payoff (docs/lead-stage-status-example.md Step 5). The
      // check runs for every mode, draft included: a draft saved here is resumable later without
      // re-confirming, so an unauthorised entry must be refused at the door rather than parked.
      if (!canConvertLead(lead.leadStage) && !options?.confirmedSkip)
        return {
          ok: false,
          error: `Advance ${lead.fullName} to ${CONVERT_READY_STAGE} before converting to an application.`,
        };
      clientId = lead.id;
      clientName = lead.fullName;
      await clientsRepo.update(lead.id, {
        familySize: clientFamilySize(form.familySize),
        coverageTier: form.coverageTier.trim() || null,
        productInterest: form.productName || null,
        selectVariant: form.selectVariant || null,
      });
      if (lead.lifecycleStage === "Lead") leadAwaitingHandOff = lead;
    } else if (!resumingDraft && form.clientMode === "existing" && form.existingClientId) {
      await assertRecordAccess("client", form.existingClientId);
      const existing = await clientsRepo.findById(form.existingClientId);
      if (!existing) return { ok: false, error: "The selected client record no longer exists." };
      clientId = existing.id;
      clientName = existing.fullName;
      const discoveryPatch: ClientUpdate = {};
      if (form.familySize.trim()) discoveryPatch.familySize = clientFamilySize(form.familySize);
      if (form.coverageTier.trim()) discoveryPatch.coverageTier = form.coverageTier.trim();
      if (form.productName) {
        discoveryPatch.productInterest = form.productName;
        discoveryPatch.selectVariant = form.selectVariant || null;
      }
      if (Object.keys(discoveryPatch).length) await clientsRepo.update(existing.id, discoveryPatch);
      // Picking a lead out of the client search is the same hand-off as the Convert button, so it
      // has to leave the board too — otherwise a lead ends up with a live application on it.
      if (existing.lifecycleStage === "Lead") leadAwaitingHandOff = existing;
    } else if (!resumingDraft && form.category === "hmo") {
      // Group HMO: the primary contact person becomes the contact record.
      const contactName = (form.companyContact || form.companyName).trim();
      const [firstName, ...rest] = contactName.split(" ");
      const created = await clientsRepo.create({
        firstName: firstName || form.companyName,
        lastName: rest.join(" ") || "(Company)",
        email: form.email || null,
        mobileNumber: form.mobile || null,
        clientType: "Corporate Contact",
        lifecycleStage: startsApplication ? "Applicant" : "Lead",
        ...(startsApplication
          ? {}
          : { leadStage: mode === "draft" ? APPLICATION_STARTED_STAGE : "New Lead", leadStatus: "New" }),
        leadSource: form.source || null,
        assignedUserId: agentId ?? (form.assignedUserId || actor.id),
        address: form.address || null,
        preferredChannel: clientChannel(form.channels[0]),
        notes: form.notes || null,
        familySize: clientFamilySize(form.familySize),
        coverageTier: form.coverageTier.trim() || null,
        selectVariant: form.selectVariant || null,
      });
      clientId = created.id;
      clientName = created.fullName;
    } else if (!resumingDraft) {
      const created = await clientsRepo.create({
        firstName: form.firstName || form.displayName.split(" ")[0],
        lastName: form.lastName || form.displayName.split(" ").slice(1).join(" ") || "—",
        email: form.email || null,
        mobileNumber: form.mobile || null,
        dateOfBirth: form.dob || null,
        address: form.address || null,
        preferredChannel: clientChannel(form.channels[0]),
        clientType: "Prospect",
        // A draft stays a Lead even when step 6 already names an Applicant status: that status
        // describes the application being drafted, not a submission that has happened. The record
        // is handed off in step 1b when the wizard is actually completed.
        lifecycleStage: startsApplication ? "Applicant" : "Lead",
        // A draft saved for a brand-new walk-in lands in `Application Started` too — the column
        // means "a draft is waiting to be finished", and leaving them at `New Lead` would hide
        // real work behind a label that says nobody has touched it.
        leadStage: startsApplication
          ? "Converted"
          : mode === "draft"
            ? APPLICATION_STARTED_STAGE
            : "New Lead",
        leadStatus: startsApplication ? null : "New",
        productInterest: form.productName || null,
        estPremium: parseAmount(form.premium),
        familySize: clientFamilySize(form.familySize),
        coverageTier: form.coverageTier.trim() || null,
        selectVariant: form.selectVariant || null,
        leadSource: form.source || null,
        assignedUserId: agentId ?? (form.assignedUserId || actor.id),
        notes: form.notes || null,
      });
      clientId = created.id;
      clientName = created.fullName;
    }

  if (!clientId) return { ok: false, error: "Could not resolve the application contact." };
  return { ok: true, clientId, clientName, resumingDraft, leadAwaitingHandOff };
}

/* ---------- 1b. lead stage / applicant hand-off ---------- */
    // Two different moments, two different consequences (docs/lead-stage-status-example.md Steps
    // 6-7): `Save as Draft` moves the STAGE to `Application Started` and the contact stays a Lead
    // on the board; only a completing save moves the LIFECYCLE and hands the record to the
    // Applicant track. Opening the wizard on its own writes neither.
async function applyLeadHandoff(ctx: WizardCreateContext, leadAwaitingHandOff: Client | null) {
  const { form, mode, actor, startsApplication } = ctx;
  const clientsRepo = getClientsRepository();
  if (leadAwaitingHandOff && startsApplication) {
      const skippedStages = stagesSkippedByConvert(leadAwaitingHandOff.leadStage);
      await clientsRepo.update(leadAwaitingHandOff.id, {
        lifecycleStage: "Applicant",
        leadStage: "Converted",
        clientType: form.category === "hmo" ? "Corporate Contact" : leadAwaitingHandOff.clientType,
      });
      await recordActivity({
        scopeType: "client",
        scopeId: leadAwaitingHandOff.id,
        activityType: "lead.converted",
        summary:
          `Converted to Applicant — application started (${form.productName || "product"})` +
          // A shortcut past the pipeline should be reviewable later, not invisible.
          (skippedStages.length ? ` — skipped ${skippedStages.join(", ")}` : ""),
        actorId: actor.id,
      });
    } else if (
      leadAwaitingHandOff &&
      leadAwaitingHandOff.leadStage !== APPLICATION_STARTED_STAGE
    ) {
      // Any save that produced an application without converting — a draft, or a completed
      // an inquiry-only type — IS the `Application Started` milestone. The card stays on the board;
      // it just moves to the column that says the paperwork is underway. Re-saving is a no-op.
      //
      // This deliberately covers the completing-but-non-converting case as well as drafts. Without
      // it that save attaches a live application to a lead and changes nothing visible about it —
      // no stage move, no timeline entry — which is exactly the silent state the board is meant to
      // rule out (`docs/lead-stage-status-example.md` Steps 6-7: nothing moves silently).
      const previousStage = leadAwaitingHandOff.leadStage;
      await clientsRepo.update(leadAwaitingHandOff.id, { leadStage: APPLICATION_STARTED_STAGE });
      await recordActivity({
        scopeType: "client",
        scopeId: leadAwaitingHandOff.id,
        activityType: "lead.stage_changed",
        summary:
          `Stage changed — ${previousStage ?? "—"} → ${APPLICATION_STARTED_STAGE} ` +
          (mode === "draft" ? "(application draft saved)" : `(${form.appType || "application"} created — still a Lead)`),
        actorId: actor.id,
      });
    }
}

/** The application-type triage shared by §2's branches. */
function deriveApplicationType(form: WizardForm): string {
    const hasSeniorApplicant = [form.dob, ...form.healthDependents.map((person) => person.dob)]
      .some((dob) => { const age = ageFromDob(dob); return typeof age === "number" && age >= 71; });
    const applicationType =
      form.category === "hmo"
        ? "Group Application"
        : form.category === "travel"
          ? "Travel Insurance"
          : hasSeniorApplicant
            ? "Senior Application"
            : form.preExisting === "Yes" || form.healthDependents.some((person) => person.preExisting === "Yes")
            ? "Medical Evaluation"
            : "Standard";
  return applicationType;
}

/** The Application row fields shared by the fresh-create and draft-update paths. */
function wizardApplicationPayload(ctx: WizardCreateContext, applicationType: string) {
  const { form, mode, actor } = ctx;
  return {
    productVersionId: form.productVersionId || null,
    planOptionId: form.planOptionId || null,
    applicationType,
    status: mode === "draft" ? "Lead" : form.status || "Applicant",
    assignedUserId: form.assignedUserId || actor.id,
    dateStarted: new Date().toISOString().slice(0, 10),
    notes: form.internalNote || form.notes || null,
    wizardState: mode === "draft" ? (form as unknown as Json) : null,
    coverageType: form.coverage || null,
    desiredStartDate: form.startDate || null,
    preferredPaymentMode: form.payFreq || null,
    estimatedPremium: parseAmount(form.premium),
    remoteSale: form.remoteSale,
    smokerStatus: form.smokerStatus || null,
    heightInches: parseAmount(form.heightInches),
    weightLbs: parseAmount(form.weightLbs),
    beneficiaryName: form.beneficiaryName || null,
    beneficiaryBirthdate: form.beneficiaryBirthDate || null,
    beneficiaryRelation: form.beneficiaryRelationship || null,
    beneficiaryContact: form.beneficiaryContact || null,
    preExistingStatus: form.preExisting || null,
    medicalNotes: form.medicalNotes || null,
  };
}

/**
 * Health workflow + requirement snapshot + activity/audit + result summary,
 * identical for a freshly created and a draft-updated Application row.
 */
async function finalizeWizardApplication(
  ctx: WizardCreateContext,
  application: Awaited<ReturnType<ReturnType<typeof getApplicationsRepository>["create"]>>,
  kind: "created" | "updated",
) {
  const { form, mode, actor, resolvedClientId, clientName, result } = ctx;
  const health = mode !== "draft" && form.category === "health"
    ? await persistHealthWorkflow(application.id, resolvedClientId, form)
    : null;
  ctx.dependentSubjects = health?.dependentSubjects ?? {};
  const unavailable = health?.unavailable ?? 0;
  if (mode !== "draft") {
    result.requirementTargets = await snapshotApplicationRequirements(application.id, application.productVersionId ?? null, form, ctx.dependentSubjects);
  }
  await recordActivity({
    scopeType: "client",
    scopeId: resolvedClientId,
    activityType: mode === "draft" ? "application.draft_saved" : `application.${kind}`,
    summary:
      kind === "created"
        ? mode === "draft"
          ? `Application draft saved — ${application.referenceNo ?? ""} (${form.productName || "product"}) · contact stays a Lead`
          : `Application created — ${application.referenceNo ?? ""} (${form.productName || "product"}) · status ${application.status}`
        : mode === "draft"
          ? "Application draft updated"
          : `Application completed — status ${application.status}`,
    actorId: actor.id,
  });
  await recordAudit({
    actorId: actor.id,
    action:
      kind === "created"
        ? mode === "draft" ? "create_draft" : "create"
        : mode === "draft" ? "update_draft" : "update",
    tableName: "applications",
    recordId: application.id,
    newValue: application as unknown as Json,
  });
  result.applicationId = application.id;
  result.summary =
    mode === "draft"
      ? kind === "created"
        ? `${clientName} saved as a draft — no messages sent.`
        : `${clientName} draft updated — no messages sent.`
      : `${clientName} — ${form.productName || "application"} · status ${application.status}.${unavailable ? ` ${unavailable} approved carrier form${unavailable === 1 ? " is" : "s are"} unavailable.` : ""}`;
}

    /**
     * Persist the shared Application record for every non-Travel wizard branch.
     *
     * Group HMO used to skip this entirely on a fresh completed save because its operational
     * Group Account branch was mutually exclusive with the generic Application branch below.
     * Draft-resume happened to work because it updated the draft before entering that branch.
     * Keeping creation in one helper makes fresh and draft-backed BC Flexi submissions converge on
     * the same Application + immutable requirement-snapshot contract (G9).
     */
async function persistNewApplication(ctx: WizardCreateContext, applicationType: string) {
  const application = await getApplicationsRepository().create({
    clientId: ctx.resolvedClientId,
    ...wizardApplicationPayload(ctx, applicationType),
  });
  await finalizeWizardApplication(ctx, application, "created");
  return application;
}

/** Update the Application row a resumed draft already owns. */
async function persistDraftUpdate(ctx: WizardCreateContext, applicationType: string) {
  const application = await getApplicationsRepository().update(
    ctx.form.draftApplicationId!,
    wizardApplicationPayload(ctx, applicationType),
  );
  await finalizeWizardApplication(ctx, application, "updated");
  return application;
}

/* ---------- 2. create the operational record (Group HMO branch) ---------- */
      // A Group Account is the operational company/roster view, while the Application is the
      // workflow record shown in /applications and the parent of the phased requirements. A fresh
      // Group HMO submission needs both; a resumed draft already updated its Application above.
async function createGroupHmoRecord(ctx: WizardCreateContext) {
  const { form, actor, resolvedClientId, clientName, result } = ctx;
  const group = await getGroupsRepository().create({
        name: form.companyName || clientName,
        productVersionId: form.productVersionId || null,
        premiumAmount: parseAmount(form.premium),
        billingCycle: form.payFreq === "Semi-annual" ? "Semi-Annual" : "Annual",
        status: "Onboarding",
        primaryContactId: resolvedClientId,
        effectiveDate: form.startDate || null,
        address: form.address || null,
        // An agent owns the group they create, otherwise it would vanish from their book (J9).
        assignedUserId: await getAgentScope(),
      });
      const validMembers = form.members.filter((m) => m.name.trim());
      for (const m of validMembers) {
        await getGroupsRepository().addMember({
          groupId: group.id,
          fullName: m.name.trim(),
          relationship: ["Principal", "Employee", "Dependent"].includes(m.rel) ? m.rel : "Employee",
          joinDate: form.startDate || null,
          lastName: m.lastName || null,
          firstName: m.firstName || null,
          middleInitial: m.middleInitial || null,
          gender: m.gender || null,
          civilStatus: m.civilStatus || null,
          nationality: m.nationality || null,
          birthDate: m.dob || null,
          placeOfBirth: m.placeOfBirth || null,
          effectiveDate: m.effectiveDate || null,
          occupationGrade: m.occupationGrade || null,
          roomAndBoardPlan: m.roomAndBoardPlan || null,
          maximumBenefitLimit: parseAmount(m.maximumBenefitLimit || ""),
          philhealthMember: m.philhealthMember === "Yes" ? true : m.philhealthMember === "No" ? false : null,
          address: m.address || null,
          email: m.email || null,
          mobileNumber: m.mobileNumber || null,
          landlineNumber: m.landlineNumber || null,
          beneficiaryName: m.beneficiaryName || null,
          beneficiaryBirthDate: m.beneficiaryBirthDate || null,
        });
      }
      await recordActivity({
        scopeType: "group_account",
        scopeId: group.id,
        activityType: "group.created",
        summary: `Group account created — ${group.name} (${validMembers.length} members)`,
        actorId: actor.id,
      });
      result.groupId = group.id;
      result.summary = `${group.name} — group account created · ${validMembers.length} members · status Onboarding.`;
}

/* ---------- 2. create the operational record (Travel branch) ---------- */
async function createTravelRecord(ctx: WizardCreateContext) {
  const { form, actor, resolvedClientId, clientName, resumingDraft, result } = ctx;
  // Backstop for the wizard's "open work" prompt: warn (not block — a repeat trip is legitimate)
  // when this client already has an open request to the same destination over overlapping dates.
  const overlapping = (await getTravelRepository().listByClient(resolvedClientId)).filter(
    (request) =>
      !CLOSED_TRAVEL_STATUSES.has(request.status) &&
      !!form.destination &&
      request.destination?.trim().toLowerCase() === form.destination.trim().toLowerCase() &&
      (!request.departureDate || !form.returnDate || request.departureDate <= form.returnDate) &&
      (!request.returnDate || !form.departure || request.returnDate >= form.departure),
  );
  const travel = await getTravelRepository().create({
        clientId: resolvedClientId,
        productVersionId: form.productVersionId || null,
        planOptionId: form.planOptionId || null,
        destination: form.destination || null,
        departureDate: form.departure || null,
        returnDate: form.returnDate || null,
        travelerCount: form.travelers.filter((traveler) => traveler.name.trim()).length,
        travelPurpose: form.travelPurpose || null,
        itinerary: form.itinerary || null,
        applicantIsTraveler: form.applicantIsTraveler,
        quotedPremium: parseAmount(form.premium),
        status: "Awaiting Payment",
        notes: form.internalNote || null,
        paymentChannelId: form.paymentChannelId || null,
        portalPaymentStatus: form.portalPaymentStatus,
        portalPaymentReference: form.portalPaymentReference || null,
        portalPaymentAmount: parseAmount(form.portalPaymentAmount),
        portalProcessingStatus: form.portalProcessingStatus,
        ...(await (async () => {
          const match = await matchCarrierForm(form, "All Ages");
          return { carrierFormLibraryId: match.document?.id ?? null, carrierFormAgeBand: "All Ages", carrierFormMatchStatus: match.document ? "Matched" : "Unavailable" };
        })()),
      });
      const validTravelers = form.travelers.filter((traveler) => traveler.name.trim());
      await getCarrierWorkflowsRepository().replaceTravelers(travel.id, validTravelers.map((traveler) => ({
        fullName: traveler.name, dateOfBirth: traveler.dob || null, nationality: traveler.nationality || null,
        gender: traveler.gender || null, contactNumber: traveler.contact || null,
        idType: traveler.idType || null, idNumber: traveler.idNumber || null,
        planOptionId: traveler.planOptionId || form.planOptionId || null,
        beneficiaryName: traveler.beneficiaryName || null, beneficiaryBirthdate: traveler.beneficiaryDob || null,
        beneficiaryRelation: traveler.beneficiaryRelationship || null, beneficiaryContact: traveler.beneficiaryContact || null,
      })));
      // Preassign real IDs while the stable preview identity is in scope. No matching by order.
      const requirementTargets: Record<string, RequirementTarget> = {};
      const requirementRows = travelWizardRequirements(form).map(({ key, ...item }) => {
        const id = crypto.randomUUID();
        requirementTargets[key] = { kind: "travel", recordId: travel.id, requirementId: id };
        return { id, ...item };
      });
      await getCarrierWorkflowsRepository().replaceTravelRequirements(travel.id, requirementRows);
      result.requirementTargets = requirementTargets;
      result.travelPortalUrl = (await getIntegrationSettingsRepository().getTravelPortal())?.portalUrl ?? null;
      // Every completed trip gets one client collection, even when the premium is not known yet.
      await getPaymentsRepository().ensureTravelCollection(travel.id);
      if (resumingDraft && form.draftApplicationId) await getApplicationsRepository().delete(form.draftApplicationId);
      await recordActivity({
        scopeType: "client",
        scopeId: resolvedClientId,
        activityType: "travel.quoted",
        summary: `Travel request created — ${travel.referenceNo ?? ""} ${form.destination ?? ""}`.trim(),
        actorId: actor.id,
      });
      result.travelRequestId = travel.id;
      result.summary = `${clientName} — travel request ${travel.referenceNo ?? ""} · Awaiting Payment.${travel.carrierFormMatchStatus === "Unavailable" ? " No approved blank Travel application form in the Library; record creation continued." : ""}`;
      if (overlapping.length) {
        result.summary += ` Note: ${overlapping.map((request) => request.referenceNo ?? "another request").join(", ")} to ${form.destination} is still open for overlapping dates.`;
      }
}

/* ---------- 3. follow-up task ---------- */
async function createWizardFollowUpTask(ctx: WizardCreateContext) {
  const { form, actor, resolvedClientId, clientName } = ctx;
  await getTasksRepository().create({
        title: `Follow up ${form.category === "hmo" ? form.companyName || clientName : clientName} — ${form.productName || "application"}`,
        tag: form.category === "travel" ? "Travel" : "Application",
        clientId: resolvedClientId,
        assignedUserId: form.assignedUserId || actor.id,
        dueDate: form.followDate ? form.followDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
        priority: form.priority === "Urgent" ? "High" : "Normal",
      });
}

/* ---------- 4. initial email draft + docs checklist ---------- */
/**
 * Binds Step 5's composition to the created record for the post-create review composer. Nothing
 * is sent or logged here; the shared composer prepares and sends only on the user's explicit Send.
 */
function wizardEmailDraft(ctx: WizardCreateContext): EmailDraftSeed {
  const { form, resolvedClientId, result } = ctx;
  const record = form.category === "travel"
    ? (result.travelRequestId ? { kind: "travel" as const, id: result.travelRequestId } : null)
    : (result.applicationId ? { kind: "application" as const, id: result.applicationId } : null);
  const requiredLibraryDocumentId = form.emailLibraryDocumentId?.trim() || undefined;
  const optionalLibraryDocumentIds = [...new Set(form.emailOptionalLibraryDocumentIds ?? [])]
    .filter((id) => id && id !== requiredLibraryDocumentId);
  return {
    origin: { type: "contact", clientId: resolvedClientId, ...(record ? { record } : {}) },
    toRecipients: form.emailToRecipients,
    ccRecipients: form.emailCcRecipients,
    subject: form.emailSubject || `Your ${form.productName || "insurance"} application`,
    body: form.emailBody,
    ...(form.emailTemplate ? { templateName: form.emailTemplate } : {}),
    ...(requiredLibraryDocumentId ? { requiredLibraryDocumentId } : {}),
    ...(optionalLibraryDocumentIds.length ? { optionalLibraryDocumentIds } : {}),
  };
}

    // Travel lives in its own lane: it already persists travel requirements
    // (replaceTravelRequirements) and logs a `travel.quoted` activity, so the generic
    // application document-checklist entry would be redundant and misleading here.
async function recordWizardDocsChecklist(ctx: WizardCreateContext) {
  const { form, actor, resolvedClientId, result } = ctx;
  // Conditional and post-agreement BC Flexi rows are visible in the wizard, but are not
      // outstanding yet. Keep this summary aligned with the persisted requirement gate.
      const items = form.checklist.filter((c) => c.isRequired !== false && !c.checked).length;
      await recordActivity({
        scopeType: "client",
        scopeId: resolvedClientId,
        activityType: "application.docs_requested",
        summary: `Document checklist requested — ${items} outstanding item${items === 1 ? "" : "s"}`,
        actorId: actor.id,
      });
      result.summary += ` Checklist of ${items} items requested.`;
}

/**
 * Create everything Step 6's "This will automatically create" list
 * promises: the client (new record,
 * existing link, or lead conversion — same record, never a duplicate), the
 * application / travel request / group account, the follow-up task, and the
 * timeline entries. Step 5's email is returned as a draft to review afterwards, never sent here.
 */
export async function createFromWizardAction(
  form: WizardForm,
  mode: WizardMode,
  options?: { confirmedSkip?: boolean },
): Promise<ActionResult<WizardResult>> {
  const actor = await getActor();
  if ("emailRecipient" in form || !Array.isArray(form.emailToRecipients) || !Array.isArray(form.emailCcRecipients) ||
      !form.emailToRecipients.every((value) => typeof value === "string") ||
      !form.emailCcRecipients.every((value) => typeof value === "string")) {
    return { ok: false, error: "Email recipients changed. Reload the wizard and review its To and CC recipients before saving." };
  }

  try {
    if (mode !== "draft" && form.sendEmail) {
      const recipients = normalizeEmailRecipients({
        toRecipients: form.emailToRecipients,
        ccRecipients: form.emailCcRecipients,
      });
      form = { ...form, emailToRecipients: recipients.toRecipients, emailCcRecipients: recipients.ccRecipients };
    }
    const selection = await validateCatalogSelection({
      productVersionId: form.productVersionId, planOptionId: form.planOptionId,
      selectVariant: form.selectVariant, completing: mode !== "draft", requireHealthPlan: true,
    });
    // Product/category control all downstream builders and writes; browser labels are not authority.
    form = {
      ...form, schemaVersion: 4,
      productName: selection?.productName ?? "",
      category: selection ? categoryForProduct(selection.productName, selection.productCategory) : "",
      selectVariant: selection && isSelectProduct(selection.productName) ? form.selectVariant : "",
    };
    if (form.category === "travel") {
      for (const planOptionId of new Set(form.travelers.map((traveler) => traveler.planOptionId).filter(Boolean))) {
        await validateCatalogSelection({ productVersionId: form.productVersionId, planOptionId, completing: false });
      }
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Choose a valid product and plan." };
  }
  const hasName = !!(form.firstName || form.displayName || form.companyName || form.existingClientId || form.convertClientId);
  const hasContact = !!(form.email || form.mobile || form.existingClientId || form.convertClientId);
  if (!hasName || !hasContact || (mode !== "draft" && !form.category))
    return {
      ok: false,
      error:
        mode === "draft"
          ? "A name and contact method are required to save a draft."
          : "Name, a contact method, and a product category are required.",
    };

  // Reject missing/duplicate preview identities before any client or operational row is written.
  if (mode !== "draft" && (form.category === "health" || form.category === "travel")) {
    try {
      const items = form.category === "health" ? healthWizardRequirements(form) : travelWizardRequirements(form);
      if (new Set(items.map((item) => item.key)).size !== items.length) {
        return { ok: false, error: "Requirement identities are duplicated. Reopen the wizard before creating this record." };
      }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Refresh the wizard requirements before creating this record." };
    }
  }

  /**
   * Whether this save actually starts an application. A draft has started nothing — it is a parked
   * wizard, resumable later — and an inquiry-only application is not one either (the
   * wizard derives `status = "Lead"` for it). Everything that takes a contact off the lead board
   * hangs off this.
   */
  const startsApplication = mode !== "draft" && form.status !== "Lead";

  try {
    const resolved = await resolveWizardContact(form, mode, actor, startsApplication, options);
    if (!resolved.ok) return resolved;

    const ctx: WizardCreateContext = {
      form,
      mode,
      actor,
      startsApplication,
      resolvedClientId: resolved.clientId,
      clientName: resolved.clientName,
      resumingDraft: resolved.resumingDraft,
      result: { clientId: resolved.clientId, summary: "" },
    };
    const { result } = ctx;

    await applyLeadHandoff(ctx, resolved.leadAwaitingHandOff);

    const applicationType = deriveApplicationType(form);

    if (ctx.resumingDraft && form.draftApplicationId && (mode === "draft" || form.category !== "travel")) {
      await persistDraftUpdate(ctx, applicationType);
    }

    /* ---------- 2. create the operational record ---------- */
    if (form.category === "hmo" && mode !== "draft") {
      // A fresh Group HMO submission needs the Application row too; a resumed
      // draft already updated its own above.
      if (!ctx.resumingDraft) await persistNewApplication(ctx, applicationType);
      await createGroupHmoRecord(ctx);
    } else if (form.category === "travel" && mode !== "draft") {
      await createTravelRecord(ctx);
    } else if (!ctx.resumingDraft) {
      await persistNewApplication(ctx, applicationType);
    }

    /* ---------- 3. follow-up task ---------- */
    if (form.createTask && mode !== "draft") await createWizardFollowUpTask(ctx);

    /* ---------- 4. docs checklist + email draft for review after creating ---------- */
    if (mode === "docs" && form.category !== "travel") await recordWizardDocsChecklist(ctx);
    if (mode !== "draft" && form.sendEmail) result.emailDraft = wizardEmailDraft(ctx);

    revalidatePath("/applications");
    revalidatePath("/prospects");
    revalidatePath("/travel");
    revalidatePath("/clients");
    revalidatePath("/tasks");
    revalidatePath(`/clients/${ctx.resolvedClientId}`);
    if (result.groupId) revalidatePath(`/group/${result.groupId}`);
    return { ok: true, data: result };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed to create the application." };
  }
}
