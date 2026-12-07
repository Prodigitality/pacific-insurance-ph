import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyWizardForm, type WizardForm } from "@/components/hub/overlays/wizard/wizard-data";

const mocks = vi.hoisted(() => ({
  getActor: vi.fn(),
  assertRecordAccess: vi.fn(),
  findApplication: vi.fn(),
  findClient: vi.fn(),
  listRequirements: vi.fn(),
  productRows: vi.fn(),
  validateCatalogSelection: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/actions/context", () => ({ getActor: mocks.getActor }));
vi.mock("@/lib/activity/log", () => ({ recordActivity: vi.fn() }));
vi.mock("@/lib/audit/log", () => ({ recordAudit: vi.fn() }));
vi.mock("@/lib/auth/agent-scope", () => ({
  assertRecordAccess: mocks.assertRecordAccess,
  getAgentScope: vi.fn(),
}));
vi.mock("@/lib/repositories/applications", () => ({
  getApplicationsRepository: () => ({ findById: mocks.findApplication }),
}));
vi.mock("@/lib/repositories/clients", () => ({
  getClientsRepository: () => ({ findById: mocks.findClient }),
}));
vi.mock("@/lib/repositories/application-requirements", () => ({
  getApplicationRequirementsRepository: () => ({ listByApplication: mocks.listRequirements }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({ select: () => ({ eq: mocks.productRows }) }),
  }),
}));
vi.mock("@/lib/communications/outbound-email", () => ({
  requireEmailSender: vi.fn(),
  outboundEmailErrorMessage: (error: unknown) => error instanceof Error ? error.message : "Email error",
}));
vi.mock("@/lib/products/catalog-selection", () => ({ validateCatalogSelection: mocks.validateCatalogSelection }));

import { createFromWizardAction, getDraftResumeAction } from "./wizard-actions";

function savedDraft(wizardState: Record<string, unknown>) {
  return { id: "draft-1", clientId: "client-1", status: "Lead", productVersionId: "version-1", wizardState };
}

function savedState(): Record<string, unknown> {
  return {
    ...emptyWizardForm(),
    productVersionId: "version-1",
    productName: "Select",
    category: "health",
    selectVariant: "Select Plus",
    email: "client@example.test",
    internalNote: "Keep this note",
    healthDependents: [{ name: "Dependent", requirementPersonKey: "person-1", preExisting: "Yes" }],
    unrelatedState: { keep: ["unchanged"] },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getActor.mockResolvedValue({ id: "actor-1", role: "Assistant", fullName: "Staff" });
  mocks.assertRecordAccess.mockResolvedValue(undefined);
  mocks.findClient.mockResolvedValue({
    id: "client-1", firstName: "Client", lastName: "Example", fullName: "Client Example",
    email: "current-client@example.test", productInterest: "Select", preferredChannel: "Gmail",
  });
  mocks.listRequirements.mockResolvedValue([]);
  mocks.productRows.mockResolvedValue({
    data: [{ id: "version-1", product: { name: "Select", category: "Primary Medical", status: "Active" }, plan_options: [] }],
    error: null,
  });
});

describe("wizard recipient resume", () => {
  it.each(["Select Plus", "Select Standard"])("converts a legacy singleton without losing %s or unrelated saved state", async (variant) => {
    const state: Record<string, unknown> = { ...savedState(), selectVariant: variant, emailRecipient: "Saved@Example.test" };
    delete state.emailToRecipients;
    delete state.emailCcRecipients;
    mocks.findApplication.mockResolvedValue(savedDraft(state));

    const result = await getDraftResumeAction("draft-1");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.form).toMatchObject({
      schemaVersion: 4, selectVariant: variant,
      emailToRecipients: ["Saved@Example.test"], emailCcRecipients: [],
      internalNote: state.internalNote, healthDependents: state.healthDependents, unrelatedState: state.unrelatedState,
    });
    expect(result.data.form).not.toHaveProperty("emailRecipient");
  });

  it("preserves intentionally empty saved recipient arrays instead of restoring the client's address", async () => {
    mocks.findApplication.mockResolvedValue(savedDraft({ ...savedState(), emailToRecipients: [], emailCcRecipients: [] }));
    const result = await getDraftResumeAction("draft-1");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.form.emailToRecipients).toEqual([]);
    expect(result.data.form.emailCcRecipients).toEqual([]);
    expect(result.data.form.email).toBe("client@example.test");
  });

  it("retains all edited To and CC recipients when the linked client has a different email", async () => {
    const recipients = { emailToRecipients: ["one@example.test", "two@example.test"], emailCcRecipients: ["cc@example.test"] };
    mocks.findApplication.mockResolvedValue(savedDraft({ ...savedState(), ...recipients }));
    const result = await getDraftResumeAction("draft-1");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.form).toMatchObject(recipients);
  });

  it.each(["", "not-a-mailbox"])("preserves legacy destination %j without inventing a corrected address", async (emailRecipient) => {
    const state = savedState();
    delete state.emailToRecipients;
    delete state.emailCcRecipients;
    mocks.findApplication.mockResolvedValue(savedDraft({ ...state, emailRecipient }));
    const result = await getDraftResumeAction("draft-1");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.form.emailToRecipients).toEqual(emailRecipient ? [emailRecipient] : []);
  });

  it("keeps the client-address prefill for old drafts that never saved any recipient field", async () => {
    const state = savedState();
    delete state.emailToRecipients;
    delete state.emailCcRecipients;
    mocks.findApplication.mockResolvedValue(savedDraft(state));
    const result = await getDraftResumeAction("draft-1");
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.form.emailToRecipients).toEqual(["client@example.test"]);
    expect(result.data.form.emailCcRecipients).toEqual([]);
  });
});

describe("wizard recipient wire boundary", () => {
  it.each(["draft", "create", "docs"] as const)("rejects an old browser's scalar envelope before %s writes", async (mode) => {
    const form: Record<string, unknown> = { ...emptyWizardForm(), emailRecipient: "old@example.test" };
    delete form.emailToRecipients;
    delete form.emailCcRecipients;
    const result = await createFromWizardAction(form as unknown as WizardForm, mode);
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/reload.*review.*To and CC/i) });
    expect(mocks.validateCatalogSelection).not.toHaveBeenCalled();
    expect(mocks.findApplication).not.toHaveBeenCalled();
    expect(mocks.findClient).not.toHaveBeenCalled();
  });

  it("rejects a mixed old/new envelope instead of ignoring the stale scalar field", async () => {
    const form = { ...emptyWizardForm(), emailRecipient: "old@example.test", emailToRecipients: ["new@example.test"], emailCcRecipients: [] };
    expect(await createFromWizardAction(form, "draft")).toMatchObject({ ok: false, error: expect.stringMatching(/reload/i) });
    expect(mocks.validateCatalogSelection).not.toHaveBeenCalled();
  });

  it("requires a To recipient before creating records for a requested email", async () => {
    const form = { ...emptyWizardForm(), sendEmail: true, emailToRecipients: [], emailCcRecipients: ["cc@example.test"] };
    expect(await createFromWizardAction(form, "create")).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.validateCatalogSelection).not.toHaveBeenCalled();
    expect(mocks.findClient).not.toHaveBeenCalled();
  });
});
