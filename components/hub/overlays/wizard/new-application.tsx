"use client";

import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type SetStateAction } from "react";

import {
  createFromWizardAction,
  getDraftResumeAction,
  getClientOpenWorkAction,
  getTravelClientFillAction,
  type ClientOpenWork,
  type AutoFilledWizardField,
  type DraftResumePayload,
  type WizardMode,
  listProductRequirementPreviewAction,
} from "@/app/(app)/applications/wizard-actions";
import { attachRequirementSelection } from "@/components/documents/requirement-attachment-client";
import type { RequirementAttachmentSelection, RequirementTarget } from "@/lib/documents/requirement-attachment.types";
import { listProductOptionsAction, type ProductOption } from "@/app/(app)/policies/actions";
import { listPaymentChannelOptionsAction } from "@/app/(app)/payments/actions";
import { listAssignableUsersAction, type AssignableUser } from "@/app/(app)/tasks/actions";
import { listActiveTemplatesAction } from "@/app/(app)/templates/actions";
import type { EmailTemplate } from "@/lib/repositories/templates/email-template.entity";
import { cn } from "@/lib/utils";
import { isSelectProduct, isSelectVariant, plansForSelectVariant, selectVariantFromInterest, type SelectVariant } from "@/lib/products/select-variant";
import { I } from "../../icons";
import { usePersona } from "../../persona";
import { BrandGlyph } from "../../shell";
import { Btn } from "../../primitives";
import { useOverlays } from "../overlay-provider";
import { openPortalWindow } from "../portal-window";
import { Step1, Step2 } from "./steps-1";
import { Step3, Step4, Step5, Step6 } from "./steps-2";
import { OpenWorkDialog } from "./open-work-dialog";
import { BlockedNotice, BlockerFlags, useRevealAfterRender, type Blocker } from "../still-needed";
import { TravelRequirementUploads } from "./travel-details-step";
import { healthWizardRequirements, travelWizardRequirements, requirementSelectionScope, withRequirementPersonKeys, wizardRequirementPreview } from "./wizard-requirements";
import {
  emptyWizardForm,
  initialiseFamilySizeSuggestion,
  categoryForProduct,
  INQUIRY_APP_TYPE,
  isInquiryAppType,
  normaliseAppType,
  parseAmount,
  uniquePlanPreferenceMatch,
  WIZ_STEPS,
  WIZ_TRAVEL_STEPS,
  type ChecklistItem,
  type WizardForm,
} from "./wizard-data";

/** A reason Create is blocked: the wizard step and control that fix it, and its inline message. */
type WizardBlocker = Blocker & { step: number; target: string; hint?: string };
/** Step-rail progress ring geometry (24px box, 2.5px stroke). */
const RING_RADIUS = 10.5;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const NO_FLAGS: ReadonlyMap<string, string> = new Map();

/**
 * New Client Application — the 6-step wizard overlay (see
 * web/new-application-wizard.md). Adapts to the product
 * category (Health / Group HMO / Travel); the split Create button fans into
 * create / create & request documents / save draft. Step 5's email is never sent on create: it
 * opens afterwards in the shared composer for explicit review and Send.
 */

export interface WizardPrefill {
  convertClientId?: string;
  convertClientName?: string;
  productInterest?: string | null;
  email?: string | null;
  dob?: string | null;
  familySize?: number | null;
  coverageTier?: string | null;
  selectVariant?: SelectVariant | null;
  /** H2a: the lead's payment frequency from Generate Proposal (Annual / Semi-annual). */
  paymentFrequency?: string | null;
  /* Display-only, for Step 2's read-only "Lead details" panel. These deliberately do NOT enter
     `WizardForm`: identity is locked to the lead record on a convert and the convert branch never
     writes them back, so keeping them out of the form means they can't drift or be re-saved. */
  mobileNumber?: string | null;
  referenceNo?: string | null;
  draftApplicationId?: string;
  /**
   * Set only by the skip-ahead confirm dialog, never by the sanctioned convert button. Kept off
   * `WizardForm` so it can't be persisted into a draft's `wizardState` and replayed later.
   */
  confirmedSkip?: boolean;
}

const AUTO_FILLED_LABEL: Record<AutoFilledWizardField, string> = {
  firstName: "First name",
  lastName: "Last name",
  email: "Email address",
  mobile: "Mobile number",
  dob: "Date of birth",
  address: "Address",
  channels: "Preferred communication channel",
  notes: "Notes",
  assignedUserId: "Assigned agent",
  appType: "Application type",
  source: "Source",
  productVersionId: "Product",
  familySize: "Family size",
  coverageTier: "Coverage tier / room preference",
  payFreq: "Payment frequency",
};

export function NewApplicationWizard({
  prefill,
  onClose,
}: {
  prefill?: WizardPrefill;
  onClose: () => void;
}) {
  const router = useRouter();
  const overlays = useOverlays();
  const persona = usePersona();
  const [pending, startTransition] = useTransition();

  const [step, setStep] = useState(1);
  const [emailRecipientsValid, setEmailRecipientsValid] = useState(false);
  const emailRecipientsEdited = useRef(false);
  // Steps finished with Next. Opening a step from the rail (forward or back) never checks it off.
  const [completed, setCompleted] = useState<ReadonlySet<number>>(() => new Set());
  const [splitOpen, setSplitOpen] = useState(false);
  const dirtyRef = useRef(false);
  const confirmationInFlightRef = useRef(false);
  // The step body scrolls; it is reset on a step change so a step never opens mid-page.
  const bodyRef = useRef<HTMLDivElement>(null);
  // Set once Create (or a "Still needed" chip) is pressed while blocked: from then on every
  // blocked field carries an inline message, so a fresh form isn't covered in warnings.
  const [flagBlockers, setFlagBlockers] = useState(false);
  const reveal = useRevealAfterRender();
  const [wizard, setWizard] = useState<{ form: WizardForm; selections: Record<string, RequirementAttachmentSelection> }>(() => ({
    form: withRequirementPersonKeys(initialiseFamilySizeSuggestion({
      ...emptyWizardForm(),
      convertClientId: prefill?.convertClientId ?? null,
      convertClientName: prefill?.convertClientName ?? null,
      clientMode: prefill?.convertClientId ? "existing" : "new",
      displayName: prefill?.convertClientName ?? "",
      email: prefill?.email ?? "",
      emailToRecipients: prefill?.email ? [prefill.email] : [],
      dob: prefill?.dob ?? "",
      familySize: prefill?.familySize != null ? String(prefill.familySize) : "",
      coverageTier: prefill?.coverageTier ?? "",
      selectVariant: isSelectProduct(prefill?.productInterest) ? prefill?.selectVariant ?? selectVariantFromInterest(prefill?.productInterest) ?? "" : "",
      payFreq: prefill?.paymentFrequency ?? "",
    })),
    selections: {},
  }));
  const setF = useCallback((update: SetStateAction<WizardForm>) => {
    setWizard((current) => {
      const form = withRequirementPersonKeys(typeof update === "function" ? update(current.form) : update);
      const sameScope = requirementSelectionScope(current.form) === requirementSelectionScope(form);
      return { form, selections: sameScope ? current.selections : {} };
    });
  }, []);
  const [persistedRequirementPreview, setPersistedRequirementPreview] = useState<DraftResumePayload["requirementPreview"]>(null);
  const [templatePreview, setTemplatePreview] = useState<{ key: string; items: ChecklistItem[] } | null>(null);
  const canonicalPreview = persistedRequirementPreview?.applicationId === wizard.form.draftApplicationId
    && persistedRequirementPreview.productVersionId === wizard.form.productVersionId && wizard.form.category !== "travel"
    ? persistedRequirementPreview
    : null;
  // One effective form supplies rendering, draft snapshots and creation. The checklist is
  // derived from immutable canonical rows or the same builders that create authoritative rows.
  const f = useMemo<WizardForm>(() => {
    const form = wizard.form;
    const checklist = canonicalPreview
      ? canonicalPreview.items
      : form.category === "health"
        ? wizardRequirementPreview(healthWizardRequirements(form))
        : form.category === "travel"
          ? wizardRequirementPreview(travelWizardRequirements(form))
          : templatePreview?.key === `${form.productVersionId}:${form.remoteSale}`
            ? templatePreview.items
            : [];
    return { ...form, checklist };
  }, [wizard.form, canonicalPreview, templatePreview]);
  const selections = wizard.selections;
  const [resumeLoading, setResumeLoading] = useState(Boolean(prefill?.draftApplicationId));
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [autoFilled, setAutoFilled] = useState<Partial<Record<AutoFilledWizardField, string>>>(() => {
    if (!prefill?.convertClientId) return {};
    return {
      ...(prefill.dob ? { dob: prefill.dob } : {}),
      ...(prefill.familySize != null ? { familySize: String(prefill.familySize) } : {}),
      ...(prefill.coverageTier ? { coverageTier: prefill.coverageTier } : {}),
      ...(prefill.paymentFrequency ? { payFreq: prefill.paymentFrequency } : {}),
    };
  });
  const [linkedClientName, setLinkedClientName] = useState<string | null>(null);

  const [products, setProducts] = useState<ProductOption[]>([]);
  /** The lead's product interest when it doesn't match any catalog product. */
  const [unmatchedProduct, setUnmatchedProduct] = useState<string | null>(null);
  const [users, setUsers] = useState<AssignableUser[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [paymentChannels, setPaymentChannels] = useState<{ id: string; label: string }[]>([]);

  useEffect(() => {
    listProductOptionsAction().then((items) => {
      setProducts(items);
      if (!prefill?.productInterest) return;
      const product = items.find((item) => isSelectProduct(prefill.productInterest)
        ? isSelectProduct(item.productName)
        : item.productName.trim().toLowerCase() === prefill.productInterest?.trim().toLowerCase());
      const variant = isSelectProduct(product?.productName) ? prefill.selectVariant ?? selectVariantFromInterest(prefill.productInterest) ?? "" : "";
      const preferredPlan = product && prefill.coverageTier
        ? uniquePlanPreferenceMatch(prefill.coverageTier, plansForSelectVariant(product.planOptions, product.productName, variant))
        : null;
      // Starting from a lead is an inquiry until someone says otherwise, so that is what the type
      // defaults to. It is consequential, not cosmetic: the inquiry type derives
      // `status = "Lead"` below, which keeps `startsApplication` false server-side — the record
      // gains an application but stays a Lead on the board until the type or status is changed.
      //
      // The default is deliberately OUTSIDE the product check. It used to be nested inside it, so a
      // lead whose product interest isn't in the catalog (several carry values that exist in
      // PRODUCT_COLORS but not in `products`) opened the wizard with no app type *and* no product,
      // and no indication why. `current.appType ||` still yields to a user's own choice.
      setF((current) => ({
        ...current,
        // A travel quote is a sale, not an inquiry (H6g): it starts as a New Insurance Application.
        appType:
          current.appType ||
          (product && categoryForProduct(product.productName, product.productCategory) === "travel"
            ? "New Insurance Application"
            : INQUIRY_APP_TYPE),
        ...(product
          ? {
              productVersionId: product.productVersionId,
              productName: product.productName,
              category: categoryForProduct(product.productName, product.productCategory),
              planOptionId: current.planOptionId || preferredPlan?.id || "",
              selectVariant: current.selectVariant || variant,
            }
          : {}),
      }));
      // Surfaced in Step 1 rather than silently dropped — the lead does have an interest on file,
      // it just isn't a product that can be sold yet.
      setUnmatchedProduct(product ? null : prefill.productInterest);
    }).catch(() => setProducts([]));
    listAssignableUsersAction().then(setUsers).catch(() => setUsers([]));
    listActiveTemplatesAction().then(setTemplates).catch(() => setTemplates([]));
    listPaymentChannelOptionsAction().then(setPaymentChannels).catch(() => setPaymentChannels([]));
  }, [prefill?.coverageTier, prefill?.productInterest, prefill?.selectVariant, setF]);

  useEffect(() => {
    if (!prefill?.draftApplicationId) return;
    let current = true;
    getDraftResumeAction(prefill.draftApplicationId)
      .then((res) => {
        if (!current) return;
        if (!res.ok || !res.data?.form) {
          const message = res.ok
            ? "The application draft returned incomplete data. Close and reopen it to try again."
            : res.error;
          setResumeError(message);
          overlays.toast("Couldn’t load application draft", message);
          return;
        }
        // A draft saved before the app-type rename carries the old spelling; map it forward
        // so its select renders a matching option instead of going blank on resume.
        emailRecipientsEdited.current = true;
        setF(withRequirementPersonKeys({ ...res.data.form, appType: normaliseAppType(res.data.form.appType) }));
        setStep(res.data.form.draftStep);
        setCompleted(new Set(Array.from({ length: res.data.form.draftStep - 1 }, (_, i) => i + 1)));
        setAutoFilled(res.data.autoFilled);
        setLinkedClientName(res.data.linkedClientName);
        setPersistedRequirementPreview(res.data.requirementPreview);
      })
      .catch(() => {
        if (!current) return;
        const message = "The application draft could not be loaded.";
        setResumeError(message);
        overlays.toast("Couldn’t load application draft", message);
      })
      .finally(() => { if (current) setResumeLoading(false); });
    return () => { current = false; };
  }, [overlays, prefill?.draftApplicationId, setF]);

  const [travelFilledFrom, setTravelFilledFrom] = useState<{ clientId: string; name: string; idNumber: string; fromPastTrip: boolean } | null>(null);
  const set = (patch: Partial<WizardForm>) => {
    const keys = Object.keys(patch);
    if (!keys.every((k) => k === "checklist")) dirtyRef.current = true;
    // The travel auto-fill is tied to the picked client: switching to "New client", clearing the
    // picker or picking someone else drops Traveler 1 (and the passport) in the same update, and
    // only if they are still that person's values.
    const filled = travelFilledFrom;
    const leavesFilledClient = !!filled && "existingClientId" in patch && patch.existingClientId !== filled.clientId;
    if (leavesFilledClient) setTravelFilledFrom(null);
    setF((s) => {
      const next = { ...s, ...patch };
      if (!leavesFilledClient || !filled) return next;
      const filledName = filled.name.trim().toLowerCase();
      const first = next.travelers[0];
      const dropFirst = !!first && first.name.trim().toLowerCase() === filledName;
      return {
        ...next,
        travelers: dropFirst ? next.travelers.slice(1) : next.travelers,
        applicantIsTraveler: dropFirst ? false : next.applicantIsTraveler,
        passport: filled.idNumber && next.passport === filled.idNumber ? "" : next.passport,
        displayName: next.displayName.trim().toLowerCase() === filledName && !next.firstName && !next.lastName ? "" : next.displayName,
      };
    });
  };

  // Form changes clear incompatible choices atomically in setF, not after a render.
  const selectionScope = requirementSelectionScope(f);
  const attachmentClientId = canonicalPreview?.clientId || f.convertClientId || (f.clientMode === "existing" ? f.existingClientId : null) || undefined;
  const selectRequirement = (key: string, selection: RequirementAttachmentSelection | null) => {
    dirtyRef.current = true;
    setWizard((current) => {
      // Ignore a result from a picker opened before its client/person scope changed.
      if (requirementSelectionScope(current.form) !== selectionScope) return current;
      const selections = { ...current.selections };
      if (selection) selections[key] = selection;
      else delete selections[key];
      return { ...current, selections };
    });
  };
  const isTravel = f.category === "travel";
  useEffect(() => {
    const clientId = f.existingClientId;
    if (!isTravel || !clientId || travelFilledFrom?.clientId === clientId) return;
    let cancelled = false;
    getTravelClientFillAction(clientId).then((res) => {
      if (cancelled || !res.ok) return;
      const fill = res.data;
      setTravelFilledFrom({ clientId, name: fill.clientName, idNumber: fill.traveler.idNumber, fromPastTrip: fill.fromPastTrip });
      setF((s) => {
        // Visible, editable fill of the first traveler row (DH12: no silent autofill). A row the
        // user already typed someone else into is left alone.
        const first = s.travelers[0];
        if (first && first.name.trim() && first.name.trim().toLowerCase() !== fill.clientName.trim().toLowerCase()) return s;
        const filled = {
          ...(first ?? { planOptionId: s.planOptionId, beneficiaryName: "", beneficiaryDob: "", beneficiaryRelationship: "", beneficiaryContact: "" }),
          ...fill.traveler,
        };
        return { ...s, applicantIsTraveler: true, passport: s.passport || fill.traveler.idNumber, travelers: [filled, ...s.travelers.slice(1)] };
      });
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isTravel, f.existingClientId, travelFilledFrom?.clientId, setF]);

  // Open work on a picked client (2026-10-06): offer to continue a draft / travel request /
  // application rather than start a duplicate. Checked once per client per wizard session, and not
  // when this wizard is itself a resumed draft.
  const [openWork, setOpenWork] = useState<{ clientId: string; clientName: string; work: ClientOpenWork } | null>(null);
  const openWorkChecked = useRef<Set<string>>(new Set());
  useEffect(() => {
    const clientId = f.existingClientId;
    if (!clientId || prefill?.draftApplicationId || f.draftApplicationId || openWorkChecked.current.has(clientId)) return;
    openWorkChecked.current.add(clientId);
    let cancelled = false;
    getClientOpenWorkAction(clientId).then((res) => {
      if (cancelled || !res.ok) return;
      const { drafts, travelRequests, applications } = res.data;
      if (drafts.length + travelRequests.length + applications.length > 0) {
        setOpenWork({ clientId, clientName: f.existingClientName || "This client", work: res.data });
      }
    }).catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [f.existingClientId, f.existingClientName, f.draftApplicationId, prefill?.draftApplicationId]);

  // H3a: the authoritative requirement list for template-driven (non-health, non-travel) products.
  useEffect(() => {
    if (!f.productVersionId || f.category === "health" || f.category === "travel" || !f.category) return;
    let cancelled = false;
    const key = `${f.productVersionId}:${f.remoteSale}`;
    listProductRequirementPreviewAction(f.productVersionId, f.remoteSale)
      .then((items) => {
        if (!cancelled) setTemplatePreview({ key, items });
      })
      .catch(() => {
        if (!cancelled) setTemplatePreview({ key, items: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [f.productVersionId, f.category, f.remoteSale]);
  // Step 4 reads as loading (not "pick a product") while the template preview for the current
  // product/remote-sale combination is still in flight.
  const checklistLoading =
    !canonicalPreview &&
    !!f.productVersionId &&
    !!f.category &&
    f.category !== "health" &&
    f.category !== "travel" &&
    templatePreview?.key !== `${f.productVersionId}:${f.remoteSale}`;

  // Keep the ref set until the dialog promise settles: both document key listeners
  // receive the cancelling Escape before its promise continuation runs.
  const requestClose = useCallback(async () => {
    if (confirmationInFlightRef.current) return;
    if (!dirtyRef.current) {
      onClose();
      return;
    }
    confirmationInFlightRef.current = true;
    try {
      const confirmed = await overlays.confirm({
        kind: "danger",
        title: "Discard application draft?",
        message: "Discard this application draft? Nothing has been saved.",
        confirmLabel: "Discard",
        cancelLabel: "Cancel",
      });
      if (confirmed) onClose();
    } finally {
      confirmationInFlightRef.current = false;
    }
  }, [onClose, overlays]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || confirmationInFlightRef.current) return;
      e.preventDefault();
      void requestClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [requestClose]);

  // Derived initial status (design): an inquiry stays a Lead; entering identity
  // or picking a product makes the record an Applicant.
  useEffect(() => {
    const st =
      isInquiryAppType(f.appType)
        ? "Lead"
        : f.firstName || f.companyName || f.productVersionId
          ? "Applicant"
          : "Lead";
    // Derived state mirrors the existing wizard behavior and does not mark the form dirty.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (st !== f.status) setF((s) => ({ ...s, status: st }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute on the inputs it derives from
  }, [f.appType, f.firstName, f.companyName, f.productVersionId]);

  const hasName = !!(f.firstName || f.displayName || f.companyName || f.existingClientId || f.convertClientId);
  const hasContact = !!(f.email || f.mobile || f.existingClientId || f.convertClientId);
  // Design also requires an assigned agent; here the empty select value means
  // "Me" (resolved to the actor server-side), so that condition always holds.
  // A draft captures an early inquiry, before a product/workflow is necessarily known.
  const canDraft = hasName && hasContact && !pending;
  const groupTooFew = f.category === "hmo" && f.members.filter((m) => m.name.trim()).length < 3;
  // Why Create is blocked, as jump-to chips (2026-10-06: a draft with no trip dates silently
  // greyed out "Create & open portal" and nothing said why). `canCreate` is derived from this
  // list so the two can't disagree. Steps are the travel screen numbers on the travel path;
  // `target` is the control a jump focuses, `hint` its inline message once flagged.
  const blockerStep = (standard: number) => (f.category === "travel" ? (standard === 5 || standard === 6 ? 2 : 1) : standard);
  const activeProduct = products.find((product) => product.productVersionId === f.productVersionId);
  const activeHealthPlan = plansForSelectVariant(activeProduct?.planOptions ?? [], f.productName, f.selectVariant)
    .find((plan) => plan.id === f.planOptionId);
  // "Existing client" with nobody picked yet is fixed in Step 1's picker, not the identity fields.
  const pickingClient = f.clientMode === "existing" && !f.existingClientId && !f.convertClientId;
  const identityStep = pickingClient ? 1 : blockerStep(2);
  const nameTarget = pickingClient ? "wiz-client-search" : f.category === "hmo" ? "wiz-company-name" : "wiz-first-name";
  const contactTarget = pickingClient ? "wiz-client-search" : f.category === "hmo" ? "wiz-company-mobile" : "wiz-mobile";
  // Every required-to-create check, met or not: Create's "Still needed" list is the unmet ones, and
  // the step rail draws each step's share of met checks as its progress ring.
  const requiredChecks: (WizardBlocker & { met: boolean })[] = [
    { label: "Client name", step: identityStep, target: nameTarget, met: hasName },
    { label: "Email or mobile", step: identityStep, target: contactTarget, met: hasContact },
    { label: "Active product", step: 1, target: "wiz-product", met: !!activeProduct },
    { label: "Application type", step: 1, target: "wiz-app-type", met: !!f.appType },
    { label: "Source", step: 1, target: "wiz-source", met: !!f.source },
    ...(f.category === "hmo" ? [{ label: "At least 3 group members", step: 3, target: "wiz-members", hint: "Add at least 3 members", met: !groupTooFew }] : []),
    ...(f.category === "travel" ? [
      { label: "Destination", step: blockerStep(3), target: "wiz-destination", met: !!f.destination },
      { label: "Departure date", step: blockerStep(3), target: "wiz-departure", met: !!f.departure },
      { label: "Return date", step: blockerStep(3), target: "wiz-return", met: !!f.returnDate },
      ...(f.departure && f.returnDate
        ? [{ label: "Return date after departure", step: blockerStep(3), target: "wiz-return", hint: "Must be after the departure date", met: f.returnDate >= f.departure }]
        : []),
      { label: "A named traveler", step: blockerStep(3), target: "wiz-travelers", hint: "Name at least one traveler", met: f.travelers.some((traveler) => traveler.name.trim()) },
    ] : []),
    ...(f.category === "health" ? [{ label: "Matching active plan option", step: 3, target: "wiz-plan-option", met: !!activeHealthPlan }] : []),
    ...(isSelectProduct(f.productName) ? [{ label: "Select variant", step: 3, target: "wiz-select-variant", met: isSelectVariant(f.selectVariant) }] : []),
    ...(f.category === "health" ? [{ label: "Coverage type", step: 3, target: "wiz-coverage", met: !!f.coverage }] : []),
    ...(f.sendEmail ? [{ label: "Valid email recipients", step: blockerStep(5), target: "wiz-email-recipients", met: emailRecipientsValid }] : []),
  ];
  const createBlockers: WizardBlocker[] = requiredChecks.filter((check) => !check.met).map(({ label, step, target, hint }) => ({ label, step, target, hint }));
  const canCreate = !pending && createBlockers.length === 0;

  // H3a: the product decides every later step (details, requirements), so it is chosen first.
  // Drafts are exempt — an early inquiry may not know its product yet.
  const productChosen = !!f.productVersionId;
  const steps = isTravel ? WIZ_TRAVEL_STEPS : WIZ_STEPS;
  const lastStep = steps.length;
  // A category switch (or a travel draft saved under the six-step flow) can leave `step` past the
  // end of the shorter travel list; clamp rather than render nothing.
  const currentStep = Math.min(step, lastStep);
  const go = (n: number) => {
    const next = Math.max(1, Math.min(lastStep, productChosen ? n : 1));
    if (!isTravel && currentStep === 5 && next > currentStep && f.sendEmail && !emailRecipientsValid) return;
    if (next !== currentStep) bodyRef.current?.scrollTo({ top: 0 });
    setStep(next);
    setF((s) => ({ ...s, draftStep: next }));
  };
  // Take the user to a blocker's field: its step, scrolled into view, focused and ringed.
  const jump = (blocker: WizardBlocker) => {
    setFlagBlockers(true);
    go(blocker.step);
    reveal(blocker.target);
  };
  const blockerFlags: ReadonlyMap<string, string> = flagBlockers
    ? new Map(createBlockers.map((blocker) => [blocker.target, blocker.hint ?? "Required to create"]))
    : NO_FLAGS;
  const advance = () => {
    setCompleted((c) => (c.has(currentStep) ? c : new Set(c).add(currentStep)));
    go(currentStep + 1);
  };
  const blockedSteps = new Set(createBlockers.map((blocker) => blocker.step));
  const stepDone = (n: number) => n !== currentStep && completed.has(n) && !blockedSteps.has(n);

  const changedAutoFilledFields = () =>
    (Object.keys(autoFilled) as AutoFilledWizardField[]).filter((field) => {
      const value = f[field];
      const current = Array.isArray(value) ? value.join(", ") : String(value ?? "");
      return current !== autoFilled[field];
    });

  const attachSelections = async (targets: Record<string, RequirementTarget> = {}): Promise<string[]> => {
    const failures: string[] = [];
    for (const [key, selection] of Object.entries(selections)) {
      const label = f.checklist.find((item) => item.requirementKey === key)?.name || key;
      const target = targets[key];
      if (!target) {
        failures.push(label);
        continue;
      }
      try {
        const receipt = await attachRequirementSelection(target, selection);
        if (!receipt.ok) failures.push(label);
      } catch {
        failures.push(label);
      }
    }
    return failures;
  };

  const finish = async (mode: WizardMode) => {
    if (pending || confirmationInFlightRef.current) return;
    // Travel (H6b): reserve the portal pop-up inside the click, before any await — pop-up
    // blockers only allow opens tied to the gesture. It is pointed at the portal on success.
    const portal = isTravel && mode !== "draft" ? openPortalWindow() : null;
    const changedFields = changedAutoFilledFields();
    if (changedFields.length > 0) {
      confirmationInFlightRef.current = true;
      let confirmed: boolean;
      try {
        confirmed = await overlays.confirm({
          title: "Save changes to linked lead?",
          message: (
            <>
              You changed {changedFields.map((field) => AUTO_FILLED_LABEL[field]).join(", ")}. Saving will update the linked lead/client record.
            </>
          ),
          confirmLabel: "Save changes",
          cancelLabel: "Review changes",
        });
      } finally {
        confirmationInFlightRef.current = false;
      }
      if (!confirmed) {
        portal?.close();
        return;
      }
    }
    startTransition(async () => {
      const res = await createFromWizardAction(f, mode, { confirmedSkip: prefill?.confirmedSkip });
      if (res.ok) {
        const titles: Record<WizardMode, string> = {
          draft: "Draft saved",
          create: res.data.groupId ? "Group account created" : "Application created",
          docs: "Application created & documents requested",
        };
        // Travel submissions live in the Travel Insurance lane (travel_requests / /travel),
        // not Applications — surface that instead of the generic "Application created" titles.
        const title = res.data.travelRequestId ? "Client moved to Travel Insurance" : titles[mode];
        const failures = mode === "draft" ? [] : await attachSelections(res.data.requirementTargets);
        const attachmentSummary = failures.length
          ? ` ${failures.length} attachment${failures.length === 1 ? "" : "s"} failed: ${failures.join("; ")}. The record was created; attach these in its requirements workflow. Do not create it again.`
          : mode === "draft" && Object.keys(selections).length
            ? " Selected attachments were not saved in the draft. Choose them again when completing it."
            : "";
        // Step 5's email, bound to the created record. Creating sent nothing: it opens in the
        // shared composer for explicit review and Send, after the receipt attachments above.
        const emailDraft = mode !== "draft" && res.data.clientId ? res.data.emailDraft : undefined;
        const emailSummary = emailDraft ? " Review the email before sending — nothing has been sent yet." : "";
        const reviewEmail = (next: { label: string; open: () => void }) => {
          if (!emailDraft || !res.data.clientId) return false;
          overlays.toast(title, res.data.summary + attachmentSummary + emailSummary, { label: next.label, onClick: next.open });
          overlays.openEngage(
            "Send Email",
            {
              clientId: res.data.clientId,
              name: (f.category === "hmo" ? f.companyName : "") || f.displayName || [f.firstName, f.lastName].filter(Boolean).join(" ") || "Client",
              email: emailDraft.toRecipients[0] || f.email || null,
              product: f.productName || null,
              premium: parseAmount(f.premium),
              record: emailDraft.origin.type === "contact" ? emailDraft.origin.record ?? null : null,
            },
            next.open,
            emailDraft,
          );
          return true;
        };
        if (res.data.travelRequestId && mode !== "draft") {
          const travelRequestId = res.data.travelRequestId;
          if (portal && res.data.travelPortalUrl) portal.location.href = res.data.travelPortalUrl;
          else portal?.close();
          router.refresh();
          onClose();
          const openTravel = () => overlays.openTravelWorkflow(travelRequestId);
          if (reviewEmail({ label: "Open travel workflow", open: openTravel })) return;
          overlays.toast(title, res.data.summary + attachmentSummary);
          openTravel();
          return;
        }
        portal?.close();
        router.refresh();
        if (res.data.groupId) router.push(`/group/${res.data.groupId}`);
        onClose();
        // H3a/L7: continue to the application's full requirement set instead of making the user
        // find "Continue Application" on the client, but through the saved-application step first:
        // the workflow's own "Step 1 of 6" otherwise reads as this wizard restarting. After the
        // email review when one was composed; a draft or a missing ID opens nothing.
        const applicationId = mode !== "draft" && !res.data.travelRequestId ? res.data.applicationId : undefined;
        const openCreated = () => { if (applicationId) overlays.open({ kind: "application-created", applicationId }); };
        if (applicationId && reviewEmail({ label: "Continue to requirements", open: openCreated })) return;
        overlays.toast(title, res.data.summary + attachmentSummary);
        openCreated();
      } else {
        portal?.close();
        overlays.toast("Couldn’t create the application", res.error);
      }
    });
  };

  const stepProps = { f, set, products, users, paymentChannels };
  const heads: Record<number, string> = isTravel
    ? { 1: "Client, trip & requirements", 2: "Review & create travel request" }
    : {
    1: "Client type & application setup",
    2: f.category === "hmo" ? "Company information" : "Client information",
    3: "Product-specific details",
    4: "Requirements & documents",
    5: "Communication & follow-up",
    6: "Review & create application",
  };

  return createPortal(
    <div className="fixed inset-0 z-[75] grid place-items-center bg-black/40 p-4 backdrop-blur-[2px]" onMouseDown={requestClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isTravel ? "New Travel Insurance Request" : "New Client Application"}
        className="relative grid h-[min(720px,94vh)] w-full max-w-[980px] grid-cols-[260px_1fr] grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-xl border border-border bg-card shadow-pop max-[800px]:grid-cols-1"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close"
          onClick={requestClose}
          className="absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
        >
          <I.plus size={20} className="rotate-45" />
        </button>

        {openWork && openWork.clientId === f.existingClientId && (
          <OpenWorkDialog
            clientName={openWork.clientName}
            work={openWork.work}
            productName={f.productName}
            onContinueDraft={(draftApplicationId) => {
              onClose();
              overlays.openWizard({ draftApplicationId });
            }}
            onOpenTravel={(travelRequestId) => {
              onClose();
              overlays.openTravelWorkflow(travelRequestId);
            }}
            onOpenApplication={(applicationId) => {
              onClose();
              overlays.openApplicationRequirements(applicationId);
            }}
            onStartNew={() => setOpenWork(null)}
            onClose={requestClose}
          />
        )}

        {/* Left rail */}
        <div className="row-span-2 flex flex-col border-r border-border-soft bg-surface-2 p-5 max-[800px]:hidden">
          <div className="mb-4 flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-[8px] bg-gradient-to-br from-[#10b981] to-[#047857]">
              <BrandGlyph size={16} />
            </span>
            <span className="text-[12.5px] font-bold">Pacific Insurance PH</span>
          </div>
          <div className="text-[17px] font-bold tracking-[-0.01em]">New Client Application</div>
          {/* Each number's outline is its step's progress ring: the share of that step's required
              fields already filled (a convert arrives with lead and product filled, so Step 1 starts
              part-way round). Steps with no required fields fill when finished with Next. */}
          <div className="mt-5 flex flex-col gap-1">
            {steps.map((s) => {
              const checks = requiredChecks.filter((check) => check.step === s.n);
              const met = checks.filter((check) => check.met).length;
              const fraction = checks.length ? met / checks.length : stepDone(s.n) ? 1 : 0;
              const complete = fraction === 1 && (checks.length > 0 || stepDone(s.n));
              const current = currentStep === s.n;
              const locked = s.n > 1 && !productChosen;
              const progressText = checks.length ? `${met} of ${checks.length} required filled` : complete ? "done" : "nothing required";
              return (
                <button
                  key={s.n}
                  onClick={() => go(s.n)}
                  disabled={locked}
                  aria-current={current ? "step" : undefined}
                  aria-label={`Step ${s.n}, ${s.label}: ${progressText}`}
                  title={locked ? "Choose a product in Step 1 first" : checks.length ? `${met} of ${checks.length} required fields filled` : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-60",
                    current ? "bg-brand-soft" : "hover:bg-hover",
                  )}
                >
                  <span className="relative grid size-6 shrink-0 place-items-center" aria-hidden="true">
                    <svg viewBox="0 0 24 24" className="absolute inset-0 size-6 -rotate-90">
                      <circle cx="12" cy="12" r={RING_RADIUS} strokeWidth={2.5} fill={complete ? "var(--brand)" : "none"} stroke={complete ? "var(--brand)" : "var(--border-strong)"} />
                      {!complete && fraction > 0 && (
                        <circle cx="12" cy="12" r={RING_RADIUS} strokeWidth={2.5} fill="none" stroke="var(--brand)" strokeLinecap="round"
                          strokeDasharray={`${fraction * RING_LENGTH} ${RING_LENGTH}`} className="transition-[stroke-dasharray] duration-300 ease-out" />
                      )}
                    </svg>
                    <span className={cn("relative text-[11.5px] font-bold tabular-nums", complete ? "text-white" : current || fraction > 0 ? "text-brand-hover" : "text-subtle")}>
                      {complete ? <I.check size={13} /> : s.n}
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block text-[12.5px] font-[650]", current ? "text-brand-hover" : "")}>{s.label}</span>
                    {checks.length > 0 && !complete && met > 0 && (
                      <span className="block text-[11px] font-[550] tabular-nums text-subtle">{met} of {checks.length} filled</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-auto rounded-md border border-border-soft bg-card px-3 py-2.5 text-[11.5px]">
            <span className="text-subtle">Initial status</span>
            <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-blue-border bg-blue-soft px-2 py-px font-[650] text-blue">
              {f.status}
            </span>
          </div>
        </div>

        {/* Body */}
        <div ref={bodyRef} className="min-h-0 overflow-y-auto p-6">
          <BlockerFlags value={blockerFlags}>
          {f.convertClientId && (
            <div className="mb-4 flex gap-2.5 rounded-md border border-brand/25 bg-brand-soft p-3.5 text-[12.5px] leading-relaxed">
              <I.user size={15} className="mt-0.5 shrink-0 text-brand" />
              {/* The app type decides whether this save converts, so the banner has to follow it:
                  the inquiry type derives status Lead, which the server reads as "don't convert".
                  Saying "Converting" there would contradict Step 1's own "Stays a Lead" pill. */}
              {f.status === "Lead" ? (
                <div>
                  <b>{f.convertClientName}</b> stays a Lead — change the application type to convert.
                </div>
              ) : (
                <div>
                  Converting <b>{f.convertClientName}</b> from Lead → Applicant on create; Save draft
                  keeps them a lead.
                </div>
              )}
            </div>
          )}
          <h2 className="mb-5 text-[18px] font-bold tracking-[-0.01em]">{heads[currentStep]}</h2>
          {resumeLoading ? (
            <div className="rounded-md border border-border-soft bg-surface-2 px-4 py-5 text-[13px] text-muted-foreground">
              Loading the linked lead and saved application details…
            </div>
          ) : resumeError ? (
            <div className="rounded-md border border-red-border bg-red-soft px-4 py-3 text-[13px] text-red">
              {resumeError}
            </div>
          ) : (
            <>
              {isTravel ? (
                currentStep === 1 ? (
                  <div className="space-y-4">
                    <Step1 {...stepProps} unmatchedProduct={unmatchedProduct} />
                    {travelFilledFrom && travelFilledFrom.clientId === f.existingClientId && (
                      <div className="flex gap-2.5 rounded-md border border-brand/25 bg-brand-soft p-3 text-[12.5px]">
                        <I.user size={15} className="mt-0.5 shrink-0 text-brand" />
                        <div>
                          Traveler details filled from <b>{travelFilledFrom.name}</b>
                          {travelFilledFrom.fromPastTrip ? " and their last trip" : ""} — check and edit them below before creating.
                        </div>
                      </div>
                    )}
                    {f.clientMode !== "existing" && (
                      <Step2 {...stepProps} linkedClientName={linkedClientName} />
                    )}
                    <Step3 {...stepProps} />
                    <TravelRequirementUploads
                      key={selectionScope}
                      f={f}
                      clientId={attachmentClientId}
                      selections={selections}
                      onSelect={selectRequirement}
                      disabled={pending}
                    />
                  </div>
                ) : (
                  <div className="space-y-4">
                    <Step5 {...stepProps} templates={templates} agentName={persona.userName} onRecipientValidityChange={setEmailRecipientsValid} recipientEditedRef={emailRecipientsEdited} />
                    <Step6 {...stepProps} />
                  </div>
                )
              ) : (
              <>
              {step === 1 && <Step1 {...stepProps} unmatchedProduct={unmatchedProduct} />}
              {step === 2 && (
                <Step2
                  {...stepProps}
                  linkedClientName={linkedClientName}
                  leadDetails={
                    prefill?.convertClientId
                      ? {
                          referenceNo: prefill.referenceNo ?? null,
                          email: prefill.email ?? null,
                          mobileNumber: prefill.mobileNumber ?? null,
                          dob: prefill.dob ?? null,
                        }
                      : undefined
                  }
                />
              )}
              {step === 3 && <Step3 {...stepProps} />}
              {step === 4 && <Step4 key={selectionScope} {...stepProps} clientId={attachmentClientId} selections={selections} onSelect={selectRequirement} disabled={pending} loading={checklistLoading} />}
              {step === 5 && <Step5 {...stepProps} templates={templates} agentName={persona.userName} onRecipientValidityChange={setEmailRecipientsValid} recipientEditedRef={emailRecipientsEdited} />}
              {step === 6 && <Step6 {...stepProps} />}
              </>
              )}
            </>
          )}
          </BlockerFlags>
        </div>

        {/* Footer: while Create is blocked, an amber bar above the buttons says why it is greyed out. */}
        <div className="col-start-2 flex flex-col border-t border-border-soft bg-surface-2 max-[800px]:col-start-1">
          {currentStep === lastStep && createBlockers.length > 0 && (
            <BlockedNotice
              id="wiz-still-needed"
              action={isTravel ? "Create & open portal" : "Create & request documents"}
              items={createBlockers}
              onJump={jump}
            />
          )}
          <div className="flex items-center gap-3 px-5 py-3.5">
            {currentStep > 1 ? (
              <Btn onClick={() => go(currentStep - 1)}>
                <I.chevRight size={15} className="rotate-180" /> Back
              </Btn>
            ) : (
              <Btn onClick={requestClose}>Cancel</Btn>
            )}
            <span className="flex-1 text-[11.5px] text-faint">
              {currentStep === 1 && !productChosen ? "Choose a product to continue — it decides the requirements" : !canDraft && "Add a name and contact method to save a draft"}
            </span>
            <Btn disabled={!canDraft || resumeLoading || !!resumeError || (currentStep === blockerStep(5) && f.sendEmail && !emailRecipientsValid)} onClick={() => finish("draft")}>
              Save draft
            </Btn>
            {currentStep < lastStep ? (
              <Btn variant="primary" disabled={resumeLoading || !!resumeError || (currentStep === 1 && !productChosen) || (!isTravel && currentStep === 5 && f.sendEmail && !emailRecipientsValid)} onClick={advance}>
                Continue <I.chevRight size={15} />
              </Btn>
            ) : (
              <div className="relative flex">
                {/* Blocked, Create keeps the disabled look but stays pressable (aria-disabled): pressing
                    it jumps to the first missing field instead of doing nothing. */}
                <Btn
                  variant="primary"
                  disabled={pending || resumeLoading || !!resumeError}
                  aria-disabled={createBlockers.length > 0 || undefined}
                  aria-describedby={createBlockers.length > 0 ? "wiz-still-needed" : undefined}
                  onClick={() => (createBlockers.length > 0 ? jump(createBlockers[0]) : finish(isTravel ? "create" : "docs"))}
                  className="rounded-r-none"
                >
                  <I.send size={15} /> {pending ? "Creating…" : isTravel ? "Create & open portal" : "Create & request documents"}
                </Btn>
                <button
                  onClick={() => setSplitOpen((o) => !o)}
                  disabled={!canCreate || resumeLoading || !!resumeError}
                  className="grid h-9 w-8 place-items-center rounded-r-md border border-l border-transparent border-l-white/25 bg-primary text-primary-foreground transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:border-border disabled:border-l-border-strong disabled:bg-surface-3 disabled:text-subtle disabled:hover:bg-surface-3"
                >
                  <I.chevDown size={15} className="rotate-180" />
                </button>
                {splitOpen && (
                  <div className="absolute bottom-11 right-0 w-[240px] overflow-hidden rounded-md border border-border bg-card py-1 shadow-pop">
                    {(
                      [
                        ["create", "Create application", "check"],
                        ["draft", "Save as draft", "doc2"],
                      ] as const
                    ).map(([mode, label, icon]) => {
                      const Ico = I[icon];
                      return (
                        <button
                          key={mode}
                          onClick={() => {
                            setSplitOpen(false);
                            finish(mode);
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] font-[550] transition-colors hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                        >
                          <Ico size={15} className="text-subtle" /> {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
