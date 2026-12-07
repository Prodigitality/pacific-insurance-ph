import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RenewalEmailDraft, RenewalEmailDraftEdit } from "@/lib/repositories/renewal-automation";

const mocks = vi.hoisted(() => ({
  getActor: vi.fn(),
  findDraft: vi.fn(),
  updateDraft: vi.fn(),
  recordAudit: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/actions/context", () => ({ getActor: mocks.getActor }));
vi.mock("@/lib/audit/log", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/lib/repositories/renewal-automation", () => ({
  getRenewalAutomationRepository: () => ({ findDraft: mocks.findDraft, updateDraft: mocks.updateDraft }),
}));
vi.mock("@/lib/repositories/external-contacts", () => ({ getExternalContactsRepository: vi.fn() }));
vi.mock("@/lib/repositories/templates", () => ({ getTemplatesRepository: vi.fn() }));

import { dismissRenewalEmailDraftAction, getRenewalEmailDraftAction, saveRenewalEmailDraftAction } from "./automation-actions";

const REVISION = "2026-12-01T00:00:00.000000+00:00";
const SAVED_REVISION = "2026-12-02T00:00:00.000000+00:00";
let stored: RenewalEmailDraft;

function edits(overrides: Partial<RenewalEmailDraftEdit> = {}): RenewalEmailDraftEdit {
  return { toRecipients: ["one@example.test"], ccRecipients: [], subject: "Renewal", body: "Review your renewal", updatedAt: REVISION, ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getActor.mockResolvedValue({ id: "actor-1", role: "Assistant", fullName: "Staff" });
  stored = {
    id: "draft-1", taskId: "task-1", renewalId: "renewal-1", clientId: "client-1", policyId: "policy-1",
    ruleName: "Renewal reminder", dueDate: "2026-12-31", toRecipients: [], ccRecipients: [], externalContactId: null,
    subject: "Renewal", body: "Review your renewal", status: "Draft", dismissalReason: null,
    communicationId: null, outboundMessageId: null, updatedAt: REVISION,
  };
  mocks.findDraft.mockImplementation(async () => ({ ...stored }));
  mocks.updateDraft.mockImplementation(async (_id: string, _actor: string, operation: string, _revision: string, input?: RenewalEmailDraftEdit) => {
    stored = operation === "save"
      ? { ...stored, ...input, updatedAt: SAVED_REVISION }
      : { ...stored, status: "Dismissed", updatedAt: SAVED_REVISION };
    return { ...stored };
  });
});

describe("renewal recipient saves", () => {
  it("normalizes and persists both recipient lists through save and reopen", async () => {
    const input = edits({
      toRecipients: [" One@Example.test ", "one@example.test", "two@example.test"],
      ccRecipients: ["two@example.test", " CC@Example.test ", "cc@example.test"],
    });
    const result = await saveRenewalEmailDraftAction("draft-1", input);
    expect(result.ok).toBe(true);
    expect(mocks.updateDraft).toHaveBeenCalledWith("draft-1", "actor-1", "save", REVISION, {
      ...input, toRecipients: ["one@example.test", "two@example.test"], ccRecipients: ["cc@example.test"],
    });
    const reopened = await getRenewalEmailDraftAction("draft-1");
    expect(reopened).toMatchObject({ ok: true, data: {
      toRecipients: ["one@example.test", "two@example.test"], ccRecipients: ["cc@example.test"],
      subject: input.subject, body: input.body, updatedAt: SAVED_REVISION,
    } });
    expect(input.toRecipients).toEqual([" One@Example.test ", "one@example.test", "two@example.test"]);
  });

  it.each([{ ccRecipients: [] }, { ccRecipients: ["cc@example.test"] }])("rejects empty To even with CC %j before saving", async ({ ccRecipients }) => {
    const result = await saveRenewalEmailDraftAction("draft-1", edits({ toRecipients: [], ccRecipients }));
    expect(result).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.updateDraft).not.toHaveBeenCalled();
    expect(mocks.recordAudit).not.toHaveBeenCalled();
  });

  it.each([
    { toRecipients: ["bad address"], ccRecipients: [] },
    { toRecipients: ["one@example.test"], ccRecipients: ["bad address"] },
    { toRecipients: ["one@example.test"], ccRecipients: ["cc@example.test\r\nBcc: hidden@example.test"] },
  ])("does not silently discard invalid recipient entries: %j", async (recipients) => {
    expect(await saveRenewalEmailDraftAction("draft-1", edits(recipients))).toMatchObject({ ok: false, error: expect.any(String) });
    expect(mocks.updateDraft).not.toHaveBeenCalled();
  });

  it("rejects an old browser's scalar save with reload and review guidance", async () => {
    const input = { recipientEmail: "old@example.test", subject: "Renewal", body: "Body", updatedAt: REVISION };
    const result = await saveRenewalEmailDraftAction("draft-1", input as unknown as RenewalEmailDraftEdit);
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/reload.*review.*To and CC/i) });
    expect(mocks.updateDraft).not.toHaveBeenCalled();
  });

  it("rejects mixed old/new envelope fields rather than silently dropping a destination", async () => {
    const result = await saveRenewalEmailDraftAction("draft-1", { ...edits(), recipientEmail: "old@example.test" } as RenewalEmailDraftEdit);
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/reload/i) });
    expect(mocks.updateDraft).not.toHaveBeenCalled();
  });

  it("retains Agent denial before accessing or updating the draft", async () => {
    mocks.getActor.mockResolvedValue({ id: "agent-1", role: "Viewer" });
    expect(await saveRenewalEmailDraftAction("draft-1", edits())).toEqual({ ok: false, error: "Renewal drafts are available to Admin and Staff only." });
    expect(mocks.findDraft).not.toHaveBeenCalled();
    expect(mocks.updateDraft).not.toHaveBeenCalled();
  });

  it("can dismiss an unsendable queued draft without requiring recipients", async () => {
    expect(await dismissRenewalEmailDraftAction("draft-1", REVISION)).toMatchObject({ ok: true, data: { status: "Dismissed", toRecipients: [], ccRecipients: [] } });
    expect(mocks.updateDraft).toHaveBeenCalledWith("draft-1", "actor-1", "dismiss", REVISION, undefined);
  });
});
