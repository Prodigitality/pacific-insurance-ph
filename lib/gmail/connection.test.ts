import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InboxSyncState } from "@/lib/repositories/inbox/inbox.entity";

const mocks = vi.hoisted(() => ({ user: vi.fn(), summary: vi.fn(), syncState: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/repositories/gmail", () => ({ getGmailRepository: () => ({ getSummary: mocks.summary }) }));
vi.mock("@/lib/repositories/inbox", () => ({ getInboxRepository: () => ({ getSyncState: mocks.syncState }) }));
// Outbound OAuth/sender configuration is outside this status contract.
vi.mock("./config", () => ({ getGmailConfig: vi.fn(), gmailConfigurationProblem: () => null }));
vi.mock("./oauth", () => ({}));
vi.mock("./access", () => ({ requireGmailMailboxPolicy: vi.fn() }));

import { getGmailConnectionStatus } from "./connection";

const push = {
  GMAIL_PUBSUB_TOPIC: "projects/pacific-insurane-ph/topics/pacific-gmail-inbox",
  GMAIL_PUBSUB_SUBSCRIPTION: "projects/pacific-insurane-ph/subscriptions/pacific-gmail-inbox-push",
  GMAIL_PUSH_SERVICE_ACCOUNT: "pacific-gmail-push@pacific-insurane-ph.iam.gserviceaccount.com",
  GMAIL_PUSH_AUDIENCE: "https://crm.example.test/api/integrations/gmail/notifications",
};
const enabled: InboxSyncState = {
  googleSubject: "subject1", oauthClientId: "client1", enabledAt: "2026-11-01T00:00:00.000Z", historyId: "12345",
  pageToken: null, recoveryHistoryId: null, watchExpiresAt: null, lastSyncedAt: "2026-11-02T00:00:00.000Z",
  lastError: null, pending: false, leaseToken: null, leaseUntil: null,
};

function configure(values: Record<string, string | undefined>) {
  const cleared = { APP_ENV: undefined, GMAIL_INBOX_MODE: undefined, GMAIL_PUBSUB_TOPIC: undefined, GMAIL_PUBSUB_SUBSCRIPTION: undefined, GMAIL_PUSH_SERVICE_ACCOUNT: undefined, GMAIL_PUSH_AUDIENCE: undefined };
  for (const [name, value] of Object.entries({ ...cleared, ...values })) vi.stubEnv(name, value);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ id: "admin", role: "Owner", status: "Active" });
  mocks.summary.mockResolvedValue({ status: "connected", mailboxEmail: "qa-mailbox@example.test", lastCheckedAt: null, grantedScopes: [] });
});
afterEach(() => { vi.unstubAllEnvs(); });

describe("incoming email status by delivery mode", () => {
  it("does not warn that a watch expired in manual mode, which never registers one", async () => {
    configure({ APP_ENV: "development", GMAIL_INBOX_MODE: "manual" });
    mocks.syncState.mockResolvedValue(enabled);
    expect(await getGmailConnectionStatus()).toMatchObject({ inboxSetupProblem: null, inbox: { enabled: true, watchExpiresAt: null, lastError: null } });
  });

  it("still reports persisted synchronization failures in manual mode", async () => {
    configure({ APP_ENV: "development", GMAIL_INBOX_MODE: "manual" });
    mocks.syncState.mockResolvedValue({ ...enabled, lastError: "gmail_api_503" });
    expect((await getGmailConnectionStatus())?.inbox?.lastError).toBe("gmail_api_503");
  });

  it.each([null, "2000-01-01T00:00:00.000Z"])("keeps the push watch warning for expiry %s", async (watchExpiresAt) => {
    configure({ APP_ENV: "production", GMAIL_INBOX_MODE: "push", ...push });
    mocks.syncState.mockResolvedValue({ ...enabled, watchExpiresAt });
    expect(await getGmailConnectionStatus()).toMatchObject({ inboxSetupProblem: null, inbox: { lastError: "gmail_watch_expired" } });
  });

  it("does not hide watch health behind an invalid environment/mode pair", async () => {
    configure({ APP_ENV: "production", GMAIL_INBOX_MODE: "manual" });
    mocks.syncState.mockResolvedValue(enabled);
    expect(await getGmailConnectionStatus()).toMatchObject({
      inboxSetupProblem: "Set GMAIL_INBOX_MODE to push for the production environment.",
      inbox: { lastError: "gmail_watch_expired" },
    });
  });
});
