import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const route = vi.hoisted(() => ({ verifyIdToken: vi.fn(), gmailConfig: vi.fn(), enqueue: vi.fn(), getSyncState: vi.fn(), sync: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("google-auth-library", () => ({ OAuth2Client: class { verifyIdToken = route.verifyIdToken; } }));
vi.mock("@/lib/gmail/config", () => ({ getGmailConfig: route.gmailConfig }));
vi.mock("@/lib/repositories/inbox", () => ({ getInboxRepository: () => ({ enqueueNotification: route.enqueue, getSyncState: route.getSyncState }) }));
vi.mock("@/lib/gmail/sync", () => ({ syncGmailInbox: route.sync }));

import { POST } from "@/app/api/integrations/gmail/notifications/route";
import { isGmailPushIdentity, parseGmailNotification } from "./notifications";

const subscription = "projects/pacific-insurane-ph/subscriptions/pacific-gmail-inbox-push";
const mailbox = "admin@pacificinsuranceph.com";
const serviceAccount = "pacific-gmail-push@pacific-insurane-ph.iam.gserviceaccount.com";
const envelope = (payload: unknown) => ({ subscription, message: { messageId: "1234567890", data: Buffer.from(JSON.stringify(payload)).toString("base64") } });

describe("authenticated Gmail delivery", () => {
  it("requires the exact verified push service account, not just any Google identity", () => {
    expect(isGmailPushIdentity({ email: serviceAccount, email_verified: true }, serviceAccount)).toBe(true);
    expect(isGmailPushIdentity({ email: mailbox, email_verified: true }, serviceAccount)).toBe(false);
    expect(isGmailPushIdentity({ email: serviceAccount, email_verified: false }, serviceAccount)).toBe(false);
    expect(isGmailPushIdentity(undefined, serviceAccount)).toBe(false);
  });

  it("preserves Gmail's decimal cursor without lossy number conversion", () => {
    const historyId = "900719925474099312345";
    expect(parseGmailNotification(envelope({ emailAddress: mailbox, historyId }), subscription, mailbox)).toEqual({ messageId: "1234567890", historyId, emailAddress: mailbox, subscription });
  });

  it.each([12345, Number.MAX_SAFE_INTEGER])("accepts numeric history ID %s without changing its value", (historyId) => {
    expect(parseGmailNotification(envelope({ emailAddress: mailbox, historyId }), subscription, mailbox)).toEqual({
      messageId: "1234567890", historyId: String(historyId), emailAddress: mailbox, subscription,
    });
  });

  it.each([0, -1, 12.5, Number.MAX_SAFE_INTEGER + 1])("rejects invalid or inexact numeric history ID %s", (historyId) => {
    expect(() => parseGmailNotification(envelope({ emailAddress: mailbox, historyId }), subscription, mailbox)).toThrow();
  });

  it("rejects a different subscription or mailbox even when the envelope is well formed", () => {
    const value = envelope({ emailAddress: mailbox, historyId: "12345" });
    expect(() => parseGmailNotification({ ...value, subscription: subscription + "-other" }, subscription, mailbox)).toThrow();
    expect(() => parseGmailNotification(envelope({ emailAddress: "other@pacificinsuranceph.com", historyId: "12345" }), subscription, mailbox)).toThrow();
  });

  it.each(["0", "-1", "1e6", "12.5", null])("rejects invalid cursors without inventing a checkpoint: %s", (historyId) => {
    expect(() => parseGmailNotification(envelope({ emailAddress: mailbox, historyId }), subscription, mailbox)).toThrow();
  });

  it("rejects noncanonical base64 rather than silently accepting decoder garbage", () => {
    const value = envelope({ emailAddress: mailbox, historyId: "12345" });
    expect(() => parseGmailNotification({ ...value, message: { ...value.message, data: value.message.data + "!" } }, subscription, mailbox)).toThrow();
  });
});

describe("Gmail push notification endpoint by inbox mode", () => {
  const audience = "https://crm.example.test/api/integrations/gmail/notifications";
  const pushEnv = {
    APP_ENV: "production", GMAIL_INBOX_MODE: "push",
    GMAIL_PUBSUB_TOPIC: "projects/pacific-insurane-ph/topics/pacific-gmail-inbox",
    GMAIL_PUBSUB_SUBSCRIPTION: subscription, GMAIL_PUSH_SERVICE_ACCOUNT: serviceAccount, GMAIL_PUSH_AUDIENCE: audience,
  };
  const configure = (values: Record<string, string | undefined>) => {
    for (const [name, value] of Object.entries({ APP_ENV: undefined, GMAIL_INBOX_MODE: undefined, GMAIL_PUBSUB_TOPIC: undefined, GMAIL_PUBSUB_SUBSCRIPTION: undefined, GMAIL_PUSH_SERVICE_ACCOUNT: undefined, GMAIL_PUSH_AUDIENCE: undefined, ...values })) vi.stubEnv(name, value);
  };
  const deliver = () => POST(new Request(audience, {
    method: "POST",
    headers: { authorization: "Bearer aaa.bbb.ccc", "content-type": "application/json" },
    body: JSON.stringify(envelope({ emailAddress: mailbox, historyId: "12345" })),
  }));
  const expectUntouched = () => {
    expect(route.verifyIdToken).not.toHaveBeenCalled();
    expect(route.gmailConfig).not.toHaveBeenCalled();
    expect(route.enqueue).not.toHaveBeenCalled();
    expect(route.sync).not.toHaveBeenCalled();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    route.gmailConfig.mockReturnValue({ senderEmail: mailbox });
    route.verifyIdToken.mockResolvedValue({ getPayload: () => ({ email: serviceAccount, email_verified: true }) });
    route.getSyncState.mockResolvedValue({});
    route.sync.mockResolvedValue({ processed: 0, complete: true, busy: false });
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("refuses push delivery in development manual mode before token verification or enqueue", async () => {
    // Pub/Sub values present in the environment must not reopen the endpoint in manual mode.
    configure({ ...pushEnv, APP_ENV: "development", GMAIL_INBOX_MODE: "manual" });
    const response = await deliver();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expectUntouched();
  });

  it.each([
    { APP_ENV: "production", GMAIL_INBOX_MODE: "manual" },
    { APP_ENV: "development", GMAIL_INBOX_MODE: "push" },
    { APP_ENV: undefined, GMAIL_INBOX_MODE: "push" },
    { APP_ENV: "production", GMAIL_INBOX_MODE: undefined },
  ])("refuses delivery with an invalid environment/mode pair %o", async (mode) => {
    configure({ ...pushEnv, ...mode });
    expect((await deliver()).status).toBe(503);
    expectUntouched();
  });

  it("keeps production push verification, enqueue and synchronization", async () => {
    configure(pushEnv);
    expect((await deliver()).status).toBe(204);
    expect(route.verifyIdToken).toHaveBeenCalledWith({ idToken: "aaa.bbb.ccc", audience });
    expect(route.enqueue).toHaveBeenCalledWith({ messageId: "1234567890", historyId: "12345", emailAddress: mailbox, subscription });
    expect(route.sync).toHaveBeenCalledOnce();
  });

  it("still rejects a push token from another identity before enqueue", async () => {
    configure(pushEnv);
    route.verifyIdToken.mockResolvedValue({ getPayload: () => ({ email: mailbox, email_verified: true }) });
    expect((await deliver()).status).toBe(403);
    expect(route.enqueue).not.toHaveBeenCalled();
  });
});
