import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type * as AccessModule from "./access";

// Compile this file's isomorphic sender as the controlled development mailbox. The shared setup
// restores the production sender before every other test file.
const DEV_SENDER = vi.hoisted(() => {
  const sender = "qa.mailbox@example.test";
  process.env.NEXT_PUBLIC_GMAIL_SENDER_EMAIL = sender;
  return sender;
});

const mocks = vi.hoisted(() => ({
  repository: {
    getMailboxPolicy: vi.fn(),
    getCredentials: vi.fn(),
    saveConnection: vi.fn(),
    recordCheck: vi.fn(),
  },
  checkRefresh: vi.fn(),
  sendAccess: vi.fn(),
  generateLink: vi.fn(),
  users: { findByEmail: vi.fn(), create: vi.fn(), update: vi.fn() },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/repositories/gmail", () => ({ getGmailRepository: () => mocks.repository }));
vi.mock("./oauth", () => ({ checkGmailRefresh: mocks.checkRefresh }));
vi.mock("@/lib/gmail/access", async (importOriginal) => ({
  ...(await importOriginal<typeof AccessModule>()),
  getGmailSendAccess: mocks.sendAccess,
}));
vi.mock("@/lib/supabase/admin", () => ({ getSupabaseAdmin: () => ({ auth: { admin: { generateLink: mocks.generateLink } } }) }));
vi.mock("@/lib/repositories/users", () => ({ getUsersRepository: () => mocks.users }));
vi.mock("@/lib/env", () => ({ env: { APP_URL: "http://localhost:3010" } }));

import { createInvitation } from "@/lib/auth/invitations";
import type { GmailDeliveryPolicy, GmailSendAccess } from "./access";
import { DEVELOPMENT_GMAIL_CALLBACK, gmailConfigurationProblem, getGmailConfig } from "./config";
import { buildOutboundMime } from "./outbound-mime";
import { GmailSendError, sendGmailMessage } from "./send-api";
import { encryptToken } from "./token-crypto";

const ID = "11111111-2222-4333-8444-555555555555";
const KEY = Buffer.alloc(32, 7);
const CLIENT_ID = "dev-client.apps.googleusercontent.com";
const SCOPES = ["openid", "https://www.googleapis.com/auth/userinfo.email", "https://www.googleapis.com/auth/gmail.send"];
const ALLOWED = ["one@example.test", "two@example.test", "copy@example.test"];
const development: GmailDeliveryPolicy = { environment: "development", senderEmail: DEV_SENDER, allowedRecipients: ALLOWED };
const tokenFields = { accessToken: "synthetic-token", googleSubject: "dev-subject", oauthClientId: CLIENT_ID };

function sendAccess(delivery: GmailDeliveryPolicy = development): GmailSendAccess {
  return { ...tokenFields, delivery };
}

function okFetch() {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ id: "msg1", threadId: "thr1" }), { status: 200 }));
}

function rawMessage(headerBlock: string): Buffer {
  return Buffer.from(`${headerBlock}\r\nSubject: Synthetic\r\n\r\nSynthetic body`, "latin1");
}

function reviewed(toRecipients: string[], ccRecipients: string[] = []): Promise<Buffer> {
  return buildOutboundMime({ id: ID, createdAt: "2026-12-08T00:00:00.000Z", toRecipients, ccRecipients, subject: "Synthetic", body: "Synthetic body", references: [], attachments: [] });
}

function stubDevelopmentConfig(): void {
  vi.stubEnv("APP_ENV", "development");
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("GOOGLE_CLIENT_ID", CLIENT_ID);
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "synthetic-dev-secret");
  vi.stubEnv("GOOGLE_REDIRECT_URI", DEVELOPMENT_GMAIL_CALLBACK);
  vi.stubEnv("GMAIL_SENDER_EMAIL", DEV_SENDER);
  vi.stubEnv("DEV_GMAIL_ALLOWED_RECIPIENTS", " One@Example.test, two@example.test,copy@example.test,one@example.test ");
  vi.stubEnv("GMAIL_TOKEN_ENCRYPTION_KEY", KEY.toString("base64"));
}

beforeEach(() => {
  vi.clearAllMocks();
  stubDevelopmentConfig();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("development Gmail configuration", () => {
  it("accepts a local controlled mailbox with a normalized allowlist", () => {
    expect(getGmailConfig()).toMatchObject({ environment: "development", senderEmail: DEV_SENDER, allowedRecipients: ALLOWED, redirectUri: "http://localhost:3010/api/integrations/gmail/callback" });
  });

  it.each([
    ["missing allowlist", "DEV_GMAIL_ALLOWED_RECIPIENTS", ""],
    ["display-name allowlist entry", "DEV_GMAIL_ALLOWED_RECIPIENTS", "One <one@example.test>"],
    ["empty allowlist entry", "DEV_GMAIL_ALLOWED_RECIPIENTS", "one@example.test,,two@example.test"],
    ["Preview deployment", "VERCEL_ENV", "preview"],
    ["Production deployment", "VERCEL_ENV", "production"],
    ["non-local callback", "GOOGLE_REDIRECT_URI", "https://preview.example.test/api/integrations/gmail/callback"],
    ["other local port", "GOOGLE_REDIRECT_URI", "http://localhost:3000/api/integrations/gmail/callback"],
    ["agency server sender", "GMAIL_SENDER_EMAIL", "admin@pacificinsuranceph.com"],
    ["missing encryption key", "GMAIL_TOKEN_ENCRYPTION_KEY", ""],
    ["missing OAuth client", "GOOGLE_CLIENT_ID", ""],
  ])("fails closed on %s", (_label, name, value) => {
    vi.stubEnv(name, value);
    expect(() => getGmailConfig()).toThrow(Error);
  });

  it("never accepts the development public sender in production mode", () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("DEV_GMAIL_ALLOWED_RECIPIENTS", "");
    vi.stubEnv("GOOGLE_REDIRECT_URI", "https://app.example.test/api/integrations/gmail/callback");
    expect(gmailConfigurationProblem()).toBe("Gmail setup must use the approved agency mailbox.");
  });
});

describe("development database mailbox policy", () => {
  async function actualAccess() {
    return vi.importActual<typeof AccessModule>("./access");
  }

  it.each([
    ["missing policy row", null],
    ["production policy mailbox", { mailboxEmail: "admin@pacificinsuranceph.com", pushSubscription: null }],
    ["production push subscription", { mailboxEmail: DEV_SENDER, pushSubscription: "projects/p/subscriptions/s" }],
  ])("rejects %s before credentials or Google are used", async (_label, policy) => {
    const { getGmailSendAccess } = await actualAccess();
    mocks.repository.getMailboxPolicy.mockResolvedValue(policy);
    await expect(getGmailSendAccess()).rejects.toMatchObject({ code: "mailbox_policy_mismatch", permanent: false });
    expect(mocks.repository.getCredentials).not.toHaveBeenCalled();
    expect(mocks.checkRefresh).not.toHaveBeenCalled();
  });

  it("returns server-derived delivery rules with send access when the policy matches", async () => {
    const { getGmailSendAccess } = await actualAccess();
    mocks.repository.getMailboxPolicy.mockResolvedValue({ mailboxEmail: DEV_SENDER, pushSubscription: null });
    mocks.repository.getCredentials.mockResolvedValue({
      id: "agency", mailboxEmail: DEV_SENDER, googleSubject: "dev-subject", oauthClientId: CLIENT_ID, grantedScopes: SCOPES,
      refreshTokenCiphertext: encryptToken("synthetic-refresh", KEY, `gmail:refresh:${CLIENT_ID}:dev-subject`), refreshTokenExpiresAt: null,
      status: "connected", connectedBy: "owner", connectedAt: "2026-12-01T00:00:00Z", lastCheckedAt: null, lastAuthErrorCode: null, revision: 1, updatedAt: "2026-12-01T00:00:00Z",
    });
    mocks.checkRefresh.mockResolvedValue({ googleSubject: "dev-subject", mailboxEmail: DEV_SENDER, grantedScopes: SCOPES, refreshToken: "synthetic-refresh", refreshTokenExpiresAt: null, accessToken: "synthetic-token" });
    await expect(getGmailSendAccess()).resolves.toEqual({ ...tokenFields, delivery: development });
  });

  it("does not require the development policy table in production", async () => {
    const { requireGmailMailboxPolicy } = await actualAccess();
    await requireGmailMailboxPolicy({ ...getGmailConfig(), environment: "production" });
    expect(mocks.repository.getMailboxPolicy).not.toHaveBeenCalled();
  });
});

describe("development transport allowlist", () => {
  it("dispatches a reviewed message whose To and CC are all allowlisted", async () => {
    const fetchImpl = okFetch();
    const raw = await reviewed(["one@example.test", "two@example.test"], ["copy@example.test"]);
    await expect(sendGmailMessage({ raw }, sendAccess(), fetchImpl)).resolves.toEqual({ gmailMessageId: "msg1", gmailThreadId: "thr1" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("accepts validly folded allowlisted recipient headers", async () => {
    const fetchImpl = okFetch();
    const raw = rawMessage(`From: Pacific Insurance PH <${DEV_SENDER}>\r\nTo: one@example.test,\r\n two@example.test\r\nCc: copy@example.test`);
    await sendGmailMessage({ raw }, sendAccess(), fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["unexpected To", () => reviewed(["one@example.test", "stranger@example.test"])],
    ["unexpected CC", () => reviewed(["one@example.test"], ["stranger@example.test"])],
  ])("rejects a reviewed message with %s before any fetch", async (_label, build) => {
    const fetchImpl = okFetch();
    const error = await sendGmailMessage({ raw: await build() }, sendAccess(), fetchImpl).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(GmailSendError);
    expect(error).toMatchObject({ outcome: "failed", code: "gmail_send_recipient_not_allowed" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  const from = `From: ${DEV_SENDER}`;
  it.each([
    ["BCC", `${from}\r\nTo: one@example.test\r\nBcc: two@example.test`],
    ["forged agency From", "From: admin@pacificinsuranceph.com\r\nTo: one@example.test"],
    ["two From mailboxes", `From: ${DEV_SENDER}, two@example.test\r\nTo: one@example.test`],
    ["duplicate From", `${from}\r\n${from}\r\nTo: one@example.test`],
    ["duplicate To", `${from}\r\nTo: one@example.test\r\nTo: two@example.test`],
    ["duplicate CC", `${from}\r\nTo: one@example.test\r\nCc: two@example.test\r\nCc: copy@example.test`],
    ["folded unexpected recipient", `${from}\r\nTo: one@example.test,\r\n\tstranger@example.test`],
    ["missing To", `${from}\r\nCc: one@example.test`],
    ["empty To", `${from}\r\nTo: `],
    ["group syntax", `${from}\r\nTo: team: one@example.test;`],
    ["Resent-To", `${from}\r\nTo: one@example.test\r\nResent-To: stranger@example.test`],
    ["Sender", `${from}\r\nSender: stranger@example.test\r\nTo: one@example.test`],
    ["bare LF header injection", `${from}\r\nTo: one@example.test\nBcc: stranger@example.test`],
    ["malformed header line", `${from}\r\nTo: one@example.test\r\nnot a header`],
    ["leading continuation", ` folded\r\n${from}\r\nTo: one@example.test`],
  ])("rejects %s with zero fetch calls", async (_label, headers) => {
    const fetchImpl = okFetch();
    await expect(sendGmailMessage({ raw: rawMessage(headers) }, sendAccess(), fetchImpl)).rejects.toMatchObject({ outcome: "failed", code: "gmail_send_recipient_not_allowed" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a message without a header terminator", async () => {
    const fetchImpl = okFetch();
    await expect(sendGmailMessage({ raw: Buffer.from(`${from}\r\nTo: one@example.test`) }, sendAccess(), fetchImpl)).rejects.toMatchObject({ code: "gmail_send_recipient_not_allowed" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("re-checks at dispatch, so a member removed after review is refused", async () => {
    const fetchImpl = okFetch();
    const raw = await reviewed(["one@example.test"], ["copy@example.test"]);
    const narrowed = sendAccess({ ...development, allowedRecipients: ["one@example.test", "two@example.test"] });
    await expect(sendGmailMessage({ raw }, narrowed, fetchImpl)).rejects.toMatchObject({ code: "gmail_send_recipient_not_allowed" });
    await expect(sendGmailMessage({ raw }, sendAccess({ ...development, allowedRecipients: [] }), fetchImpl)).rejects.toMatchObject({ code: "gmail_send_recipient_not_allowed" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("leaves production recipient rules unchanged", async () => {
    const fetchImpl = okFetch();
    const raw = rawMessage("From: admin@pacificinsuranceph.com\r\nTo: client@example.test");
    await sendGmailMessage({ raw }, sendAccess({ environment: "production", senderEmail: "admin@pacificinsuranceph.com", allowedRecipients: [] }), fetchImpl);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("development invitation delivery", () => {
  function invite(email: string) {
    mocks.users.findByEmail.mockResolvedValue(null);
    mocks.generateLink.mockResolvedValue({ data: { user: { id: "invitee-1" }, properties: { hashed_token: "synthetic-hash" } }, error: null });
    mocks.users.create.mockImplementation(async (input: { id: string; email: string; fullName: string; role: string }) => ({ ...input, status: "Invited" }));
    mocks.sendAccess.mockResolvedValue(sendAccess());
    return createInvitation({ email, fullName: "Synthetic Invitee", role: "Assistant", invitedBy: { id: "owner-1", fullName: "Synthetic Owner" } });
  }

  it("keeps an out-of-allowlist invitation unsent and returns the local copy link", async () => {
    const fetchSpy = okFetch();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await invite("new.staff@example.test");
    expect(result).toMatchObject({ emailed: false });
    expect(result.emailProblem).toContain("gmail_send_recipient_not_allowed");
    expect(new URL(result.inviteUrl).origin).toBe("http://localhost:3010");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends an allowlisted invitation through the same guarded transport", async () => {
    const fetchSpy = okFetch();
    vi.stubGlobal("fetch", fetchSpy);
    await expect(invite("one@example.test")).resolves.toMatchObject({ emailed: true });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
