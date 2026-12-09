import { beforeEach, describe, expect, it, vi } from "vitest";
import { simpleParser } from "mailparser";
import { createHash } from "node:crypto";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/gmail/access", () => ({ getGmailReadAccess: vi.fn(), getGmailSendAccess: vi.fn() }));
vi.mock("@/lib/gmail/api", () => ({ gmailRequest: vi.fn() }));
vi.mock("@/lib/gmail/reply", () => ({ getReplyDraft: vi.fn() }));
const sources = vi.hoisted(() => ({
  client: vi.fn(), application: vi.fn(), medical: vi.fn(), claim: vi.fn(),
  applicationRequirements: vi.fn(), claimRequirements: vi.fn(), payments: vi.fn(),
  contact: vi.fn(), documents: vi.fn(), renewal: vi.fn(), submission: vi.fn(), officers: vi.fn(),
}));
vi.mock("@/lib/repositories/clients", () => ({ getClientsRepository: () => ({ findById: sources.client }) }));
vi.mock("@/lib/repositories/applications", () => ({ getApplicationsRepository: () => ({ findById: sources.application, medicalReviewProblem: sources.medical }) }));
vi.mock("@/lib/repositories/claims", () => ({ getClaimsRepository: () => ({ findById: sources.claim }) }));
vi.mock("@/lib/repositories/application-requirements", () => ({ getApplicationRequirementsRepository: () => ({ listByApplication: sources.applicationRequirements }) }));
vi.mock("@/lib/repositories/claim-requirements", () => ({ getClaimRequirementsRepository: () => ({ listByClaim: sources.claimRequirements }) }));
vi.mock("@/lib/repositories/payments", () => ({ getPaymentsRepository: () => ({ listByApplication: sources.payments }) }));
vi.mock("@/lib/repositories/external-contacts", () => ({ getExternalContactsRepository: () => ({ findById: sources.contact }) }));
vi.mock("@/lib/repositories/documents", () => ({ getDocumentsRepository: () => ({ findById: sources.documents }) }));
vi.mock("@/lib/repositories/renewal-automation", () => ({ getRenewalAutomationRepository: () => ({ findDraft: sources.renewal }) }));
vi.mock("@/lib/submissions/submission-files", () => ({
  loadSubmissionSource: sources.submission, listSubmissionContacts: sources.officers,
  outstandingItems: (items: { isRequired: boolean; status: string }[]) => items.filter((item) => item.isRequired && ["Pending", "Incomplete"].includes(item.status)),
}));

import type { OutboundClaim, OutboundEmail, OutboundEmailRepository, OutboundResult, PrepareOutboundInput } from "@/lib/repositories/outbound-email";
import { GmailAuthorizationError } from "@/lib/gmail/policy";
import { GmailSendError } from "@/lib/gmail/send-api";
import type { Client } from "@/lib/repositories/clients";
import type { User } from "@/lib/repositories/users";
import { EmailAttachmentError, type AttachmentManifestEntry, type LoadedAttachment } from "./email-attachments";
import { createOutboundEmailService, outboundEmailErrorMessage, outboundPayloadHash, requireEmailSender, type OutboundEmailDeps } from "./outbound-email";
import { STALE_SENDING_MS, type EmailDraftSeed, type EmailOrigin } from "./outbound-email.types";
import { EmailRecipientsError } from "./email-recipients";
import { getReplyDraft } from "@/lib/gmail/reply";
import { getCurrentUser } from "@/lib/auth/current-user";

const ID = "11111111-2222-4333-8444-555555555555";
const NOW = Date.parse("2026-11-04T02:00:00.000Z");
const actor = { id: "actor-1", role: "Assistant", status: "Active" } as User;
const access = {
  accessToken: "token", googleSubject: "subject1", oauthClientId: "client1",
  delivery: { environment: "production" as const, senderEmail: "admin@pacificinsuranceph.com", allowedRecipients: [] },
};
const CLIENT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RECORD = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OFFICER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DOCUMENT = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const SECOND_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const REVISION = "2026-11-04T00:00:00Z";

beforeEach(() => {
  vi.clearAllMocks();
  sources.client.mockResolvedValue({ id: CLIENT, lifecycleStage: "Lead", proposalStatus: "Received" });
  sources.application.mockResolvedValue({ id: RECORD, clientId: CLIENT, status: "In progress" });
  sources.claim.mockResolvedValue({ id: RECORD, clientId: CLIENT });
  sources.medical.mockResolvedValue(null);
  sources.applicationRequirements.mockResolvedValue([{ isRequired: true, status: "Pending", documentName: "ID" }]);
  sources.claimRequirements.mockResolvedValue([{ isRequired: true, status: "Incomplete", documentName: "Claim form" }]);
  sources.payments.mockResolvedValue([{ amount: 1000 }]);
  sources.contact.mockResolvedValue({ id: OFFICER, email: "officer@example.test", department: "New Business", status: "Active" });
  sources.documents.mockResolvedValue({ id: DOCUMENT, clientId: CLIENT, documentType: "Illustrative Proposal", status: "Uploaded", filePath: "synthetic/proposal.pdf" });
  sources.renewal.mockResolvedValue({ id: RECORD, clientId: CLIENT, renewalId: RECORD, status: "Draft", updatedAt: REVISION, externalContactId: null, ruleName: "Reminder" });
  sources.submission.mockResolvedValue({ id: RECORD, clientId: CLIENT, items: [{ requirementId: DOCUMENT, documentName: "Application form", appliesTo: null, isRequired: true, status: "Verified", documents: [{ id: DOCUMENT, name: "form.pdf" }] }] });
  sources.officers.mockResolvedValue([{ id: OFFICER, email: "officer@example.test", name: "Officer" }]);
  vi.mocked(getReplyDraft).mockResolvedValue({
    messageId: RECORD, clientId: CLIENT, targetKind: "client", targetId: CLIENT, googleSubject: "subject1",
    recipient: "reply@example.test", subject: "Re: Hello", inReplyTo: "<original@example.test>", references: ["<original@example.test>"], threadId: "thread-original",
  });
});

function row(overrides: Partial<OutboundEmail> = {}): OutboundEmail {
  return {
    id: ID, communicationId: "comm-1", preparedBy: actor.id, actorId: actor.id, googleSubject: "subject1", oauthClientId: "client1",
    clientId: "client-1", origin: { type: "contact", clientId: "client-1" }, sourceKey: "contact:client:client-1:a@example.test",
    toRecipients: ["a@example.test"], ccRecipients: [], subject: "Hello", body: "Body", templateName: null, externalContactId: null, replyToMessageId: null,
    targetKind: "client", targetId: "client-1", rfcMessageId: `<crm.${ID}@pacificinsuranceph.com>`, inReplyTo: null, references: [],
    requestedThreadId: null, attachments: [], payloadHash: "a".repeat(64), generation: 0, repeatOf: null, state: "prepared",
    dispatchToken: null, dispatchStartedAt: null, acceptedAt: null, gmailMessageId: null, gmailThreadId: null, errorCode: null,
    providerHttpStatus: null, effectsAppliedAt: null, acceptanceMetadata: {}, createdAt: new Date(NOW - 1_000).toISOString(),
    ...overrides,
  };
}

/** Models the SQL contract: atomic single claim, token-checked finish, idempotent effects. */
function memoryRepository(initial: OutboundEmail) {
  let current = initial;
  const history = new Map<string, OutboundEmail>([[initial.id, initial]]);
  const calls = { claim: 0, finish: [] as OutboundResult[], effects: 0, failPrepared: [] as string[] };
  const failures = { finish: false, effects: false };
  const repository: OutboundEmailRepository = {
    prepare: vi.fn(async (_actor: string, input: PrepareOutboundInput) => {
      const existing = history.get(input.id);
      if (existing) {
        if (existing.payloadHash !== input.payloadHash) throw new Error("outbound_intent_conflict");
        return existing;
      }
      if (input.repeatOfId) {
        const prior = history.get(input.repeatOfId);
        if (!prior || (prior.state !== "failed" && !(prior.state === "accepted" && prior.effectsAppliedAt))) throw new Error("outbound_repeat_invalid");
      }
      if (!input.repeatOfId) {
        const duplicate = [...history.values()].find((item) => item.payloadHash === input.payloadHash && item.state !== "failed");
        if (duplicate) return duplicate;
      }
      const origin = input.origin;
      const key = origin.type === "contact" ? `${origin.record?.kind ?? "client"}:${origin.record?.id ?? origin.clientId}`
        : origin.type === "submission" ? `${origin.kind}:${origin.id}`
        : origin.type === "reply" ? origin.messageId
        : "clientId" in origin ? origin.clientId : origin.id;
      current = row({ ...input, sourceKey: `${origin.type}:${key}:${input.toRecipients[0]}`, repeatOf: input.repeatOfId });
      history.set(current.id, current);
      return current;
    }),
    get: async (_actor, id) => id === current.id ? current : history.get(id) ?? null,
    list: async () => [current],
    listAgency: async () => [],
    claim: async (): Promise<OutboundClaim> => {
      calls.claim++;
      if (current.state !== "prepared") return { claimed: false, dispatchToken: null, message: current, blockedBy: null, problem: null };
      const blocking = [...history.values()].find((item) => item.id !== current.id && item.sourceKey === current.sourceKey && ["sending", "unknown"].includes(item.state));
      if (blocking) return { claimed: false, dispatchToken: null, message: current, blockedBy: blocking, problem: null };
      current = { ...current, state: "sending", dispatchToken: "token-1", dispatchStartedAt: new Date(NOW).toISOString() };
      history.set(current.id, current);
      return { claimed: true, dispatchToken: "token-1", message: current, blockedBy: null, problem: null };
    },
    failPrepared: async (_actor, _id, code) => {
      calls.failPrepared.push(code);
      if (current.state === "prepared") current = { ...current, state: "failed", errorCode: code };
      history.set(current.id, current);
      return current;
    },
    finish: async (_id, token, result) => {
      calls.finish.push(result);
      if (failures.finish) throw new Error("db down");
      if (token !== current.dispatchToken) throw new Error("token");
      current = result.state === "accepted"
        ? { ...current, state: "accepted", gmailMessageId: result.gmailMessageId, gmailThreadId: result.gmailThreadId, acceptedAt: result.acceptedAt ?? null, errorCode: result.errorCode ?? null }
        : { ...current, state: result.state, errorCode: result.errorCode };
      history.set(current.id, current);
      return current;
    },
    applyEffects: async () => {
      calls.effects++;
      if (failures.effects) throw new Error("effects failed");
      if (current.state === "accepted" && !current.effectsAppliedAt) current = { ...current, effectsAppliedAt: new Date(NOW).toISOString() };
      history.set(current.id, current);
      return current;
    },
  };
  return { repository, calls, failures, read: () => current };
}

function service(store: ReturnType<typeof memoryRepository>, overrides: Partial<OutboundEmailDeps> = {}, realOrigins = false) {
  const send = vi.fn<OutboundEmailDeps["send"]>(async () => ({ gmailMessageId: "gm-1", gmailThreadId: "th-1" }));
  const gmailRead = vi.fn();
  const svc = createOutboundEmailService({
    repository: () => store.repository,
    sender: async () => actor,
    ...(!realOrigins ? { resolve: async (draft: EmailDraftSeed) => ({
      client: { id: "client-1" } as Client, origin: draft.origin, targetKind: "client" as const, targetId: "client-1", summary: "s",
      requiredTo: null, subject: draft.subject, externalContactId: null, inReplyTo: null, references: [],
      requestedThreadId: null, googleSubject: null, draft,
    }) } : {}),
    loadReviewed: async () => [],
    resolveAttachments: async () => [],
    connection: async () => ({ googleSubject: "subject1", oauthClientId: "client1", status: "connected" }),
    sendAccess: async () => access,
    readAccess: async () => access,
    send,
    gmailRead,
    markReconnectRequired: vi.fn(async () => undefined),
    now: () => NOW,
    ...overrides,
  });
  return { svc, send, gmailRead };
}

describe("sendPrepared", () => {
  let store: ReturnType<typeof memoryRepository>;
  beforeEach(() => { store = memoryRepository(row()); });

  it("dispatches once when two callers compete for the same intent", async () => {
    const { svc, send } = service(store);
    const [first, second] = await Promise.all([svc.sendPrepared(ID), svc.sendPrepared(ID)]);
    expect(send).toHaveBeenCalledTimes(1);
    // The loser reports whatever the winner has recorded so far; it never dispatches or fails.
    expect([first.state, second.state].every((state) => state === "accepted" || state === "sending")).toBe(true);
    expect(store.calls.claim).toBe(2);
    expect(store.read().state).toBe("accepted");
    expect(store.calls.effects).toBe(1);
  });

  it("returns the accepted status for a replay without contacting Gmail again", async () => {
    const { svc, send } = service(store);
    await svc.sendPrepared(ID);
    const replay = await svc.sendPrepared(ID);
    expect(replay.state).toBe("accepted");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["timeout", new GmailSendError("unknown", "gmail_send_timeout"), "unknown"],
    ["ambiguous 5xx", new GmailSendError("unknown", "gmail_send_unknown", 503), "unknown"],
    ["malformed success", new GmailSendError("unknown", "gmail_send_invalid_response", 200), "unknown"],
    ["unexpected exception", new Error("socket"), "unknown"],
    ["proven rejection", new GmailSendError("failed", "gmail_send_rejected", 400), "failed"],
    ["development recipient guard", new GmailSendError("failed", "gmail_send_recipient_not_allowed"), "failed"],
  ])("records %s truthfully and never retries", async (_label, error, state) => {
    const failing = vi.fn(async () => { throw error; });
    const { svc } = service(store, { send: failing });
    const view = await svc.sendPrepared(ID);
    expect(view.state).toBe(state);
    expect(store.read().state).toBe(state);
    expect(store.calls.finish).toHaveLength(1);
    expect(failing).toHaveBeenCalledTimes(1);
    expect(store.calls.effects).toBe(0);
  });

  it("marks the connection for reconnect on an explicit 401 while keeping the send outcome", async () => {
    const mark = vi.fn(async () => undefined);
    const { svc } = service(store, { send: vi.fn(async () => { throw new GmailSendError("failed", "gmail_send_auth_required", 401); }), markReconnectRequired: mark });
    expect((await svc.sendPrepared(ID)).state).toBe("failed");
    expect(mark).toHaveBeenCalledTimes(1);
  });

  it("reports an uncertain outcome, never failure, when persisting Gmail's acceptance fails", async () => {
    store.failures.finish = true;
    const { svc, send } = service(store);
    const view = await svc.sendPrepared(ID);
    expect(view.state).toBe("unknown");
    expect(view.errorCode).toBe("gmail_send_persistence_unavailable");
    expect(view.canRepeat).toBe(false);
    // The ledger still shows the dispatch; another click cannot resend.
    store.failures.finish = false;
    expect((await svc.sendPrepared(ID)).state).toBe("sending");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("keeps an accepted send visibly sent with pending effects, and status checks only retry the effects", async () => {
    store.failures.effects = true;
    const { svc, send, gmailRead } = service(store);
    const view = await svc.sendPrepared(ID);
    expect(view).toMatchObject({ state: "accepted", effectsPending: true, canRepeat: false });
    store.failures.effects = false;
    const checked = await svc.check(ID);
    expect(checked).toMatchObject({ state: "accepted", effectsPending: false });
    expect(send).toHaveBeenCalledTimes(1);
    expect(gmailRead).not.toHaveBeenCalled();
  });

  it("fails before dispatch when a reviewed attachment changed", async () => {
    const { svc, send } = service(store, { loadReviewed: async () => { throw new EmailAttachmentError("changed", "unavailable"); } });
    const view = await svc.sendPrepared(ID);
    expect(view.state).toBe("failed");
    expect(store.calls.failPrepared).toEqual(["gmail_send_attachment_unavailable"]);
    expect(store.calls.claim).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it("leaves the intent ready when Google is transiently unreachable before claim", async () => {
    const { svc, send } = service(store, { sendAccess: async () => { throw new GmailAuthorizationError("provider_unavailable", false); } });
    await expect(svc.sendPrepared(ID)).rejects.toThrow("Nothing was sent");
    expect(store.read().state).toBe("prepared");
    expect(store.calls.claim).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it("records a revoked grant as not sent without claiming", async () => {
    const { svc } = service(store, { sendAccess: async () => { throw new GmailAuthorizationError("invalid_grant", true); } });
    expect((await svc.sendPrepared(ID)).state).toBe("failed");
    expect(store.calls.failPrepared).toEqual(["gmail_send_auth_required"]);
  });

  it("keeps the intent ready and explains a development mailbox policy mismatch before claim", async () => {
    const { svc, send } = service(store, { sendAccess: async () => { throw new GmailAuthorizationError("mailbox_policy_mismatch", false); } });
    await expect(svc.sendPrepared(ID)).rejects.toThrow("mailbox policy");
    expect(store.read().state).toBe("prepared");
    expect(store.calls.claim).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("check (reconciliation)", () => {
  // Gmail rewrites Message-ID on send; only the server-built intent header identifies the copy.
  const sentMessage = (overrides: Record<string, unknown> = {}, headers: Record<string, string> = {}) => ({
    id: "gm-9", threadId: "th-9", internalDate: String(NOW - 60_000), labelIds: ["SENT"],
    payload: { headers: Object.entries({ "Message-Id": "<gmail-assigned@mail.gmail.com>", "X-PIPH-Outbound-ID": ID, From: "Pacific Insurance PH <admin@pacificinsuranceph.com>", To: "a@example.test", Subject: "Hello", ...headers }).map(([name, value]) => ({ name, value })) },
    ...overrides,
  });
  const unrelated = { id: "gm-1", threadId: "th-1", labelIds: ["SENT"], payload: { headers: [{ name: "To", value: "a@example.test" }, { name: "Subject", value: "Other" }] } };

  /** The real reader is generic over parsed JSON; the fake returns provider-shaped JSON. */
  function fakeReader(fn: (path: string) => unknown) {
    const mock = vi.fn(async (path: string) => fn(path));
    const typed = mock as unknown as OutboundEmailDeps["gmailRead"];
    return { mock, typed };
  }

  it("finalizes an unknown send from exactly one matching SENT message using Gmail's original time", async () => {
    const store = memoryRepository(row({ state: "unknown", dispatchToken: "token-1", dispatchStartedAt: new Date(NOW - 600_000).toISOString(), errorCode: "gmail_send_timeout" }));
    const gmailRead = fakeReader((path) => path.startsWith("messages?") ? { messages: [{ id: "gm-1" }, { id: "gm-9" }] } : path.startsWith("messages/gm-1") ? unrelated : sentMessage());
    const { svc, send } = service(store, { gmailRead: gmailRead.typed });
    const view = await svc.check(ID);
    expect(view.state).toBe("accepted");
    expect(store.calls.finish[0]).toMatchObject({ state: "accepted", gmailMessageId: "gm-9", occurredAt: new Date(NOW - 60_000).toISOString() });
    const started = Math.floor((NOW - 600_000) / 1000);
    expect(gmailRead.mock.mock.calls[0][0]).toBe(`messages?q=${encodeURIComponent(`in:sent to:a@example.test after:${started - 600} before:${started + 172_800}`)}&includeSpamTrash=true&maxResults=100`);
    expect(send).not.toHaveBeenCalled();
    expect(store.calls.effects).toBe(1);
  });

  it.each([
    ["no search results", () => ({ messages: [] })],
    ["a match without the SENT label", (path: string) => path.startsWith("messages?") ? { messages: [{ id: "gm-9" }] } : sentMessage({ labelIds: ["INBOX"] })],
    ["only unrelated sent mail in the window", (path: string) => path.startsWith("messages?") ? { messages: [{ id: "gm-1" }] } : unrelated],
    ["a copy with this ID but a different recipient", (path: string) => path.startsWith("messages?") ? { messages: [{ id: "gm-9" }] } : sentMessage({}, { To: "other@example.test" })],
    ["two copies with this ID", (path: string) => path.startsWith("messages?") ? { messages: [{ id: "gm-9" }, { id: "gm-10" }] } : sentMessage()],
  ])("keeps the outcome unknown with %s and never sends", async (_label, reader) => {
    const store = memoryRepository(row({ state: "unknown", dispatchToken: "token-1", dispatchStartedAt: new Date(NOW - 600_000).toISOString() }));
    const { svc, send } = service(store, { gmailRead: fakeReader(reader).typed });
    const view = await svc.check(ID);
    expect(view.state).toBe("unknown");
    expect(view.canRepeat).toBe(false);
    expect(view.notice).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
    expect(store.calls.finish.every((result) => result.state !== "failed")).toBe(true);
  });

  it("explicitly marks a stale sending row unknown and never re-claims it", async () => {
    const store = memoryRepository(row({ state: "sending", dispatchToken: "token-1", dispatchStartedAt: new Date(NOW - STALE_SENDING_MS - 1).toISOString() }));
    const { svc, send } = service(store, { gmailRead: fakeReader(() => ({ messages: [] })).typed });
    expect((await svc.get(ID)).state).toBe("unknown");
    const view = await svc.check(ID);
    expect(view.state).toBe("unknown");
    expect(store.read().state).toBe("unknown");
    expect(store.calls.claim).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it("does not reconcile a send that is still within its dispatch window", async () => {
    const store = memoryRepository(row({ state: "sending", dispatchToken: "token-1", dispatchStartedAt: new Date(NOW - 5_000).toISOString() }));
    const gmailRead = vi.fn();
    const { svc } = service(store, { gmailRead });
    expect((await svc.check(ID)).state).toBe("sending");
    expect(gmailRead).not.toHaveBeenCalled();
  });
});

describe("outboundPayloadHash", () => {
  const attachment: AttachmentManifestEntry = { source: { type: "document", id: "d1" }, fileName: "a.pdf", mimeType: "application/pdf", size: 3, sha256: "b".repeat(64) };
  const input = {
    origin: { type: "renewal_draft" as const, id: "r1", updatedAt: "2026-11-01T00:00:00Z" }, clientId: "c", targetKind: "renewal", targetId: "r",
    toRecipients: ["a@example.test"], ccRecipients: [], subject: "S", body: "B", templateName: null, externalContactId: null, inReplyTo: null, references: [],
    requestedThreadId: null, attachments: [attachment],
  };

  it("ignores optimistic-concurrency revisions so an explicit retry after a reviewed save keeps the same identity", () => {
    expect(outboundPayloadHash(input)).toBe(outboundPayloadHash({ ...input, origin: { ...input.origin, updatedAt: "2026-11-02T00:00:00Z" } }));
  });

  it("changes when any transmitted content or attachment bytes change", () => {
    const original = outboundPayloadHash(input);
    expect(outboundPayloadHash({ ...input, body: "B2" })).not.toBe(original);
    expect(outboundPayloadHash({ ...input, attachments: [{ ...attachment, sha256: "c".repeat(64) }] })).not.toBe(original);
    expect(outboundPayloadHash({ ...input, toRecipients: ["b@example.test"] })).not.toBe(original);
    expect(outboundPayloadHash({ ...input, ccRecipients: ["b@example.test"] })).not.toBe(original);
  });

  it("retains the captured pre-array singleton payload digest", () => {
    // Captured from the old implementation before replacing the recipient wire shape.
    expect(outboundPayloadHash(input)).toBe("83beaa27355cb8e31fabf3e87613666d24d15420bfa3ef1122f4849553809412");
  });

  it("hashes membership by field, not recipient order", () => {
    const multi = { ...input, toRecipients: ["a@example.test", "b@example.test"], ccRecipients: ["c@example.test", "d@example.test"] };
    expect(outboundPayloadHash(multi)).toBe(outboundPayloadHash({ ...multi, toRecipients: [...multi.toRecipients].reverse(), ccRecipients: [...multi.ccRecipients].reverse() }));
    expect(outboundPayloadHash(multi)).not.toBe(outboundPayloadHash({ ...multi, toRecipients: ["a@example.test", "c@example.test"], ccRecipients: ["b@example.test", "d@example.test"] }));
  });
});

function draftFor(origin: EmailOrigin = { type: "contact", clientId: CLIENT }): EmailDraftSeed {
  return {
    origin, toRecipients: ["a@example.test", "second@example.test"], ccRecipients: ["copy@example.test"],
    subject: "Hello", body: "Body", externalContactId: OFFICER, documentIds: [DOCUMENT],
  };
}

describe("prepare source policy and recipient envelope", () => {
  const origins: EmailOrigin[] = [
    { type: "contact", clientId: CLIENT },
    { type: "application_missing", id: RECORD },
    { type: "claim_missing", id: RECORD },
    { type: "billing", id: RECORD },
    { type: "submission", kind: "application", id: RECORD, contactId: OFFICER },
    { type: "submission", kind: "claim", id: RECORD, contactId: OFFICER },
    { type: "proposal_request", clientId: CLIENT },
    { type: "proposal_delivery", clientId: CLIENT },
    { type: "renewal_draft", id: RECORD, updatedAt: REVISION },
    { type: "reply", messageId: RECORD },
  ];
  const protectedOrigins = origins.filter((origin) => ["submission", "proposal_request", "reply"].includes(origin.type));

  it.each(origins)("preserves added To/CC through review, persistence and dispatch for $type", async (origin) => {
    const store = memoryRepository(row());
    const bytes = Buffer.from("%PDF-synthetic proposal\n");
    const attachments: LoadedAttachment[] = [{
      entry: {
        source: { type: "document", id: DOCUMENT }, fileName: "proposal.pdf", mimeType: "application/pdf",
        size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"),
      },
      bytes,
    }];
    const { svc, send } = service(store, {
      resolveAttachments: async () => attachments,
      loadReviewed: async () => attachments,
    }, true);
    const draft = draftFor(origin);
    if (["submission", "proposal_request"].includes(origin.type)) draft.toRecipients.push("officer@example.test");
    if (origin.type === "reply") draft.toRecipients.push("reply@example.test");
    const prepared = await svc.prepare({ intentId: SECOND_ID, draft });
    const first = origin.type === "reply" ? "reply@example.test"
      : ["submission", "proposal_request"].includes(origin.type) ? "officer@example.test" : "a@example.test";
    expect(prepared.toRecipients[0]).toBe(first);
    expect(prepared.toRecipients).toEqual(first === "a@example.test" ? ["a@example.test", "second@example.test"] : [first, "a@example.test", "second@example.test"]);
    expect(prepared.ccRecipients).toEqual(["copy@example.test"]);
    expect(store.read().clientId).toBe(CLIENT);
    const sent = await svc.sendPrepared(SECOND_ID);
    expect(sent).toMatchObject({ state: "accepted" });
    const sentInput = vi.mocked(send).mock.calls[0][0];
    const mime = await simpleParser(sentInput.raw);
    const to = Array.isArray(mime.to) ? mime.to : [mime.to];
    const cc = Array.isArray(mime.cc) ? mime.cc : [mime.cc];
    expect(to.flatMap((field) => field?.value ?? []).map((mailbox) => mailbox.address)).toEqual(prepared.toRecipients);
    expect(cc.flatMap((field) => field?.value ?? []).map((mailbox) => mailbox.address)).toEqual(prepared.ccRecipients);
    expect(mime.bcc).toBeUndefined();
    expect(mime.attachments.map(({ filename, content }) => ({ filename, content }))).toEqual([{ filename: "proposal.pdf", content: bytes }]);
  });

  it.each(protectedOrigins)("rejects an omitted or CC-only mandatory address during prepare for $type", async (origin) => {
    const store = memoryRepository(row());
    const { svc } = service(store, {}, true);
    const mandatory = origin.type === "reply" ? "reply@example.test" : "officer@example.test";
    for (const ccRecipients of [[], [mandatory]]) {
      await expect(svc.prepare({ intentId: SECOND_ID, draft: { ...draftFor(origin), ccRecipients } })).rejects.toMatchObject({ field: "toRecipients" });
    }
    expect(store.repository.prepare).not.toHaveBeenCalled();
  });

  it.each(protectedOrigins)("refuses a persisted omitted or CC-only protected address before claim for $type", async (origin) => {
    const mandatory = origin.type === "reply" ? "reply@example.test" : "officer@example.test";
    for (const ccRecipients of [[], [mandatory]]) {
      const store = memoryRepository(row({ origin, clientId: CLIENT, targetId: CLIENT, externalContactId: OFFICER, ccRecipients }));
      const { svc, send } = service(store, {}, true);
      expect(await svc.sendPrepared(ID)).toMatchObject({ state: "failed", errorCode: "gmail_send_source_changed" });
      expect(store.calls.claim).toBe(0);
      expect(send).not.toHaveBeenCalled();
    }
  });

  it("ignores forged reply metadata and uses live Reply-To, subject and threading", async () => {
    const store = memoryRepository(row());
    const { svc } = service(store, {}, true);
    const draft = draftFor({ type: "reply", messageId: RECORD, requiredToRecipient: "forged@example.test" } as EmailOrigin);
    draft.toRecipients.push("reply@example.test");
    const view = await svc.prepare({ intentId: SECOND_ID, draft });
    expect(store.read()).toMatchObject({
      origin: { type: "reply", messageId: RECORD, requiredToRecipient: "reply@example.test" },
      subject: "Re: Hello", requestedThreadId: "thread-original", inReplyTo: "<original@example.test>",
      references: ["<original@example.test>"],
    });
    expect(view.toRecipients).toEqual(["reply@example.test", "a@example.test", "second@example.test"]);
  });

  it("uses the exact authoritative submission package instead of browser-selected attachments", async () => {
    const store = memoryRepository(row());
    const attachments = vi.fn<OutboundEmailDeps["resolveAttachments"]>(async () => []);
    const { svc } = service(store, { resolveAttachments: attachments }, true);
    await svc.prepare({ intentId: SECOND_ID, draft: {
      ...draftFor({ type: "submission", kind: "application", id: RECORD, contactId: OFFICER }),
      toRecipients: ["officer@example.test"], documentIds: [SECOND_ID], requiredLibraryDocumentId: SECOND_ID,
      optionalLibraryDocumentIds: [SECOND_ID], emailAttachments: [{ messageId: SECOND_ID, partId: "evil" }],
    } });
    expect(attachments.mock.calls[0][0]).toMatchObject({
      documentIds: [DOCUMENT], requiredLibraryDocumentId: undefined, optionalLibraryDocumentIds: [], emailAttachments: [],
    });
  });

  it.each([
    ["missing documents already received", { type: "application_missing", id: RECORD }, () => sources.applicationRequirements.mockResolvedValue([])],
    ["claim requirements already received", { type: "claim_missing", id: RECORD }, () => sources.claimRequirements.mockResolvedValue([])],
    ["billing without a billed amount", { type: "billing", id: RECORD }, () => sources.payments.mockResolvedValue([])],
    ["uncleared medical review", { type: "submission", kind: "application", id: RECORD, contactId: OFFICER }, () => sources.medical.mockResolvedValue("required")],
    ["outstanding checklist", { type: "submission", kind: "claim", id: RECORD, contactId: OFFICER }, () => sources.submission.mockResolvedValue({ clientId: CLIENT, items: [{ isRequired: true, status: "Pending", documentName: "Claim form" }] })],
    ["unavailable officer", { type: "submission", kind: "application", id: RECORD, contactId: OFFICER }, () => sources.officers.mockResolvedValue([])],
    ["inactive proposal officer", { type: "proposal_request", clientId: CLIENT }, () => sources.contact.mockResolvedValue({ email: "officer@example.test", status: "Inactive", department: "New Business" })],
    ["proposal not received", { type: "proposal_delivery", clientId: CLIENT }, () => sources.client.mockResolvedValue({ id: CLIENT, lifecycleStage: "Lead", proposalStatus: "Requested" })],
    ["foreign proposal attachment", { type: "proposal_delivery", clientId: CLIENT }, () => sources.documents.mockResolvedValue({ clientId: SECOND_ID, documentType: "Illustrative Proposal", filePath: "foreign.pdf" })],
    ["stale renewal revision", { type: "renewal_draft", id: RECORD, updatedAt: REVISION }, () => sources.renewal.mockResolvedValue({ status: "Draft", updatedAt: "newer" })],
    ["unlinked reply", { type: "reply", messageId: RECORD }, () => vi.mocked(getReplyDraft).mockRejectedValue(new Error("Unlinked"))],
  ] as const)("retains source eligibility: %s", async (_label, origin, invalidate) => {
    invalidate();
    const store = memoryRepository(row());
    const { svc, send } = service(store, {}, true);
    await expect(svc.prepare({ intentId: SECOND_ID, draft: { ...draftFor(origin), toRecipients: ["a@example.test", "officer@example.test", "reply@example.test"] } })).rejects.toThrow();
    expect(store.repository.prepare).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    { recipient: "a@example.test" },
    { toRecipients: ["a@example.test"] },
    { toRecipients: ["a@example.test"], ccRecipients: [], recipient: "a@example.test" },
  ])("rejects old browser wire shapes with reload/review guidance: %j", async (recipients) => {
    const store = memoryRepository(row());
    const { svc } = service(store, {}, true);
    const draft = { origin: { type: "contact", clientId: CLIENT }, subject: "Hello", body: "Body", ...recipients } as unknown as EmailDraftSeed;
    await expect(svc.prepare({ intentId: SECOND_ID, draft })).rejects.toThrow(/Reload.*review/);
    expect(sources.client).not.toHaveBeenCalled();
    expect(store.repository.prepare).not.toHaveBeenCalled();
  });

  it("maps field-specific validation failures without hiding their actionable message", () => {
    const error = new EmailRecipientsError("Fix the CC address.", "ccRecipients");
    expect(outboundEmailErrorMessage(error)).toBe("Fix the CC address.");
  });
});

describe("immutable review and workflow locking", () => {
  it.each(["toRecipients", "ccRecipients"] as const)("rejects changing only %s under an already reviewed intent", async (field) => {
    const store = memoryRepository(row());
    const { svc } = service(store);
    const draft = draftFor();
    await svc.prepare({ intentId: SECOND_ID, draft });
    await expect(svc.prepare({ intentId: SECOND_ID, draft: { ...draft, [field]: [...draft[field], "added@example.test"] } })).rejects.toThrow("outbound_intent_conflict");
    expect(store.read()[field]).toEqual(draft[field]);
  });

  it("reuses an accepted intent for ordering-only edits without another send", async () => {
    const store = memoryRepository(row());
    const { svc, send } = service(store);
    const draft = draftFor();
    await svc.prepare({ intentId: SECOND_ID, draft });
    await svc.sendPrepared(SECOND_ID);
    const duplicate = await svc.prepare({ intentId: DOCUMENT, draft: { ...draft, toRecipients: [...draft.toRecipients].reverse() } });
    expect(duplicate.id).toBe(SECOND_ID);
    await svc.sendPrepared(duplicate.id);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("keeps a CC-only edit behind the same unknown-outcome source lock", async () => {
    const store = memoryRepository(row({ state: "unknown", dispatchToken: "old-token", dispatchStartedAt: new Date(NOW).toISOString() }));
    const { svc, send } = service(store);
    const draft = { ...draftFor({ type: "contact", clientId: "client-1" }), toRecipients: ["a@example.test"], ccRecipients: ["new-copy@example.test"] };
    await svc.prepare({ intentId: SECOND_ID, draft });
    const blocked = await svc.sendPrepared(SECOND_ID);
    expect(blocked).toMatchObject({ state: "prepared", notice: expect.stringContaining("still being sent or confirmed") });
    expect(store.read().sourceKey).toBe("contact:client:client-1:a@example.test");
    expect(send).not.toHaveBeenCalled();
  });

  it.each(["submission", "proposal_request", "reply"] as const)("blocks a changed live protected primary after review for %s, even when it was an added To", async (type) => {
    const origin: EmailOrigin = type === "submission" ? { type, kind: "application", id: RECORD, contactId: OFFICER }
      : type === "proposal_request" ? { type, clientId: CLIENT } : { type, messageId: RECORD };
    const store = memoryRepository(row());
    const { svc, send } = service(store, {}, true);
    await svc.prepare({ intentId: SECOND_ID, draft: { ...draftFor(origin), toRecipients: ["officer@example.test", "reply@example.test", "changed@example.test"] } });
    if (type === "submission") sources.officers.mockResolvedValue([{ id: OFFICER, email: "changed@example.test" }]);
    else if (type === "proposal_request") sources.contact.mockResolvedValue({ id: OFFICER, email: "changed@example.test", department: "New Business", status: "Active" });
    else vi.mocked(getReplyDraft).mockResolvedValue({ ...(await getReplyDraft(RECORD)), recipient: "changed@example.test" });
    expect(await svc.sendPrepared(SECOND_ID)).toMatchObject({ state: "failed", errorCode: "gmail_send_source_changed" });
    expect(store.calls.claim).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it.each(["subject", "threadId", "targetId"] as const)("rechecks the live reply %s before claiming", async (field) => {
    const store = memoryRepository(row());
    const { svc, send } = service(store, {}, true);
    await svc.prepare({ intentId: SECOND_ID, draft: { ...draftFor({ type: "reply", messageId: RECORD }), toRecipients: ["reply@example.test"] } });
    vi.mocked(getReplyDraft).mockResolvedValue({ ...(await getReplyDraft(RECORD)), [field]: "changed" });
    expect(await svc.sendPrepared(SECOND_ID)).toMatchObject({ state: "failed", errorCode: "gmail_send_source_changed" });
    expect(store.calls.claim).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it("honors a last-moment database protected-recipient rejection without dispatch", async () => {
    const store = memoryRepository(row());
    store.repository.claim = vi.fn(async () => ({
      claimed: false, dispatchToken: null, message: row({ state: "failed", errorCode: "gmail_send_source_changed" }),
      blockedBy: null, problem: "outbound_required_recipient",
    }));
    const { svc, send } = service(store);
    expect(await svc.sendPrepared(ID)).toMatchObject({ state: "failed", notice: expect.stringContaining("in To") });
    expect(send).not.toHaveBeenCalled();
  });

  it("dispatches and explicitly repeats a prepared legacy singleton without rewriting its hash", async () => {
    const legacyHash = "d9bdc13f15448d46a248bbfcf2647209edbdfc426ecfc8394ac3cf05ca3ec947";
    const store = memoryRepository(row({ payloadHash: legacyHash }));
    const { svc, send } = service(store);
    expect(await svc.sendPrepared(ID)).toMatchObject({ state: "accepted", canRepeat: true });
    expect(store.read().payloadHash).toBe(legacyHash);
    await svc.prepare({ intentId: SECOND_ID, repeatOfId: ID, draft: {
      ...draftFor({ type: "contact", clientId: "client-1" }), toRecipients: ["a@example.test"], ccRecipients: [],
    } });
    expect(store.read().payloadHash).toBe(legacyHash);
    expect(store.read().repeatOf).toBe(ID);
    await svc.sendPrepared(SECOND_ID);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("complete To/CC reconciliation", () => {
  function evidence(headers: { name: string; value: string }[]) {
    return {
      id: "gm-copy", threadId: "thread-copy", internalDate: String(NOW - 1000), labelIds: ["SENT"],
      payload: { headers: [
        { name: "X-PIPH-Outbound-ID", value: ID }, { name: "From", value: "Pacific Insurance PH <admin@pacificinsuranceph.com>" },
        { name: "Subject", value: "Hello" }, ...headers,
      ] },
    };
  }

  function reader(message: unknown): OutboundEmailDeps["gmailRead"] {
    return vi.fn(async (path: string) => path.startsWith("messages?") ? { messages: [{ id: "gm-copy" }] } : message) as unknown as OutboundEmailDeps["gmailRead"];
  }

  const envelope = { toRecipients: ["a@example.test", "second@example.test"], ccRecipients: ["copy@example.test", "other-copy@example.test"] };
  const validHeaders = [
    { name: "To", value: "\"Second, Person\" <SECOND@example.test>,\r\n Person <a@example.test>" },
    { name: "Cc", value: "Other (desk) <other-copy@example.test>, \"Copy: Person\" <COPY@example.test>" },
  ];

  it("accepts identical sets in different header order with quoted names, comments and folded lines", async () => {
    const store = memoryRepository(row({ ...envelope, state: "unknown", dispatchToken: "token-1" }));
    const { svc, send } = service(store, { gmailRead: reader(evidence(validHeaders)) });
    expect(await svc.check(ID)).toMatchObject({ state: "accepted", ...envelope });
    expect(store.calls.finish).toHaveLength(1);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ["missing To member", [{ name: "To", value: "a@example.test" }, validHeaders[1]]],
    ["unexpected To member", [{ name: "To", value: "a@example.test, second@example.test, extra@example.test" }, validHeaders[1]]],
    ["missing CC member", [validHeaders[0], { name: "Cc", value: "copy@example.test" }]],
    ["unexpected CC member", [validHeaders[0], { name: "Cc", value: "copy@example.test, other-copy@example.test, extra@example.test" }]],
    ["CC header omitted", [validHeaders[0]]],
    ["To member moved to CC", [{ name: "To", value: "a@example.test" }, { name: "Cc", value: "second@example.test, copy@example.test, other-copy@example.test" }]],
    ["CC member moved to To", [{ name: "To", value: "a@example.test, second@example.test, copy@example.test" }, { name: "Cc", value: "other-copy@example.test" }]],
    ["any BCC", [...validHeaders, { name: "Bcc", value: "hidden@example.test" }]],
    ["empty BCC", [...validHeaders, { name: "Bcc", value: "" }]],
    ["malformed To token", [{ name: "To", value: "a@example.test, second@example.test, not-an-address" }, validHeaders[1]]],
    ["malformed CC token", [validHeaders[0], { name: "Cc", value: "copy@example.test, not-an-address" }]],
    ["unterminated angle address", [{ name: "To", value: "a@example.test, <second@example.test" }, validHeaders[1]]],
    ["unterminated quoted name", [{ name: "To", value: "\"Name <a@example.test>, second@example.test" }, validHeaders[1]]],
    ["group recipient syntax", [{ name: "To", value: "Group: a@example.test, second@example.test;" }, validHeaders[1]]],
    ["control in To", [{ name: "To", value: "a@example.test, second@example.test\u0000" }, validHeaders[1]]],
    ["header injection in CC", [validHeaders[0], { name: "Cc", value: "copy@example.test\r\nBcc: other-copy@example.test" }]],
    ["empty To list item", [{ name: "To", value: "a@example.test,, second@example.test" }, validHeaders[1]]],
    ["trailing CC separator", [validHeaders[0], { name: "Cc", value: "copy@example.test, other-copy@example.test," }]],
    ["duplicate To address", [{ name: "To", value: "a@example.test, A@example.test, second@example.test" }, validHeaders[1]]],
    ["duplicate CC address", [validHeaders[0], { name: "Cc", value: "copy@example.test, COPY@example.test, other-copy@example.test" }]],
    ["duplicate To header", [...validHeaders, { name: "to", value: validHeaders[0].value }]],
    ["conflicting To header", [...validHeaders, { name: "To", value: "wrong@example.test" }]],
    ["duplicate CC header", [...validHeaders, { name: "CC", value: validHeaders[1].value }]],
    ["duplicate intent header", [...validHeaders, { name: "X-PIPH-Outbound-ID", value: ID }]],
    ["conflicting intent header", [...validHeaders, { name: "X-PIPH-Outbound-ID", value: SECOND_ID }]],
    ["duplicate From header", [...validHeaders, { name: "From", value: "admin@pacificinsuranceph.com" }]],
    ["wrong sender", [...validHeaders, { name: "From", value: "wrong@example.test" }]],
  ])("keeps %s unknown and never sends", async (_label, headers) => {
    const store = memoryRepository(row({ ...envelope, state: "unknown", dispatchToken: "token-1" }));
    const { svc, send } = service(store, { gmailRead: reader(evidence(headers)) });
    expect(await svc.check(ID)).toMatchObject({ state: "unknown", canRepeat: false });
    expect(store.calls.finish).toHaveLength(0);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("reconciliation evidence identity", () => {
  it.each([
    ["wrong sender", { From: "wrong@example.test" }, { threadId: "thread-valid" }],
    ["different subject", { Subject: "Other" }, { threadId: "thread-valid" }],
    ["invalid thread", {}, { threadId: "<unsafe>" }],
    ["missing thread", {}, { threadId: undefined }],
  ])("never confirms %s even with matching recipients and intent", async (_label, changedHeaders, changedMessage) => {
    const headers = {
      "X-PIPH-Outbound-ID": ID, From: "admin@pacificinsuranceph.com", To: "a@example.test", Subject: "Hello", ...changedHeaders,
    };
    const message = { id: "gm1", labelIds: ["SENT"], payload: { headers: Object.entries(headers).map(([name, value]) => ({ name, value })) }, ...changedMessage };
    const gmailRead = vi.fn(async (path: string) => path.startsWith("messages?") ? { messages: [{ id: "gm1" }] } : message) as unknown as OutboundEmailDeps["gmailRead"];
    const store = memoryRepository(row({ state: "unknown", dispatchToken: "token-1" }));
    const { svc, send } = service(store, { gmailRead });
    expect(await svc.check(ID)).toMatchObject({ state: "unknown", canRepeat: false });
    expect(send).not.toHaveBeenCalled();
  });
});

describe("explicit retry safety", () => {
  it.each(["sending", "unknown"] as const)("rejects explicit repeats of an outcome still %s", async (state) => {
    const store = memoryRepository(row({ state, dispatchToken: "token-1" }));
    const { svc, send } = service(store);
    await expect(svc.prepare({ intentId: SECOND_ID, repeatOfId: ID, draft: draftFor() })).rejects.toThrow("outbound_repeat_invalid");
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps server-only reply snapshots out of singleton payload identity", () => {
    const input = {
      origin: { type: "reply" as const, messageId: RECORD }, clientId: CLIENT, targetKind: "client", targetId: CLIENT,
      toRecipients: ["reply@example.test"], ccRecipients: [], subject: "Re: Hello", body: "Body",
      templateName: null, externalContactId: null, inReplyTo: "<original@example.test>", references: ["<original@example.test>"],
      requestedThreadId: "thread-original", attachments: [],
    };
    const snapshot = { ...input, origin: { ...input.origin, requiredToRecipient: "reply@example.test" } };
    expect(outboundPayloadHash(snapshot)).toBe(outboundPayloadHash(input));
  });
});

describe("protected workflow source locks", () => {
  it.each(["submission", "proposal_request", "reply"] as const)("keeps additional To and edited CC under the same unknown %s outcome lock", async (type) => {
    const origin: EmailOrigin = type === "submission" ? { type, kind: "application", id: RECORD, contactId: OFFICER }
      : type === "proposal_request" ? { type, clientId: CLIENT } : { type, messageId: RECORD };
    const draft = { ...draftFor(origin), toRecipients: [type === "reply" ? "reply@example.test" : "officer@example.test", "second@example.test"] };
    const store = memoryRepository(row());
    const send = vi.fn<OutboundEmailDeps["send"]>(async () => { throw new GmailSendError("unknown", "gmail_send_timeout"); });
    const { svc } = service(store, { send }, true);
    await svc.prepare({ intentId: SECOND_ID, draft });
    expect(await svc.sendPrepared(SECOND_ID)).toMatchObject({ state: "unknown" });
    const key = store.read().sourceKey;
    await svc.prepare({ intentId: DOCUMENT, draft: {
      ...draft, toRecipients: [...draft.toRecipients, "added@example.test"], ccRecipients: ["new-copy@example.test"],
    } });
    expect(store.read().sourceKey).toBe(key);
    expect(await svc.sendPrepared(DOCUMENT)).toMatchObject({ state: "prepared", notice: expect.stringContaining("still being sent or confirmed") });
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("sending authorization", () => {
  it.each([
    null,
    { id: "viewer", role: "Viewer", status: "Active" },
    { id: "inactive-admin", role: "Admin", status: "Inactive" },
    { id: "invited-staff", role: "Assistant", status: "Invited" },
  ])("denies unauthorized senders before reading recipients or records: %j", async (user) => {
    vi.mocked(getCurrentUser).mockResolvedValue(user as User | null);
    const store = memoryRepository(row());
    const { svc, send } = service(store, { sender: requireEmailSender }, true);
    await expect(svc.prepare({ intentId: SECOND_ID, draft: draftFor() })).rejects.toMatchObject({ status: 403 });
    expect(sources.client).not.toHaveBeenCalled();
    expect(store.repository.prepare).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });
});
