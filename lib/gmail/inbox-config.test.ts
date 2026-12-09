import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getGmailInboxConfig, gmailInboxConfigurationProblem, isManualGmailInbox } from "./inbox-config";

const push = {
  GMAIL_PUBSUB_TOPIC: "projects/pacific-insurane-ph/topics/pacific-gmail-inbox",
  GMAIL_PUBSUB_SUBSCRIPTION: "projects/pacific-insurane-ph/subscriptions/pacific-gmail-inbox-push",
  GMAIL_PUSH_SERVICE_ACCOUNT: "pacific-gmail-push@pacific-insurane-ph.iam.gserviceaccount.com",
  GMAIL_PUSH_AUDIENCE: "https://crm.example.test/api/integrations/gmail/notifications",
};
const noPush = { GMAIL_PUBSUB_TOPIC: undefined, GMAIL_PUBSUB_SUBSCRIPTION: undefined, GMAIL_PUSH_SERVICE_ACCOUNT: undefined, GMAIL_PUSH_AUDIENCE: undefined };

// Every relevant variable is set explicitly so ambient/global test setup cannot decide the outcome.
function configure(values: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries({ ...noPush, ...values })) vi.stubEnv(name, value);
}

afterEach(() => { vi.unstubAllEnvs(); });

describe("Gmail inbox delivery mode", () => {
  it("accepts development manual mode without any Pub/Sub resources", () => {
    configure({ APP_ENV: "development", GMAIL_INBOX_MODE: "manual" });
    expect(getGmailInboxConfig()).toEqual({ mode: "manual" });
    expect(gmailInboxConfigurationProblem()).toBeNull();
  });

  it("never exposes Pub/Sub resources in manual mode, even when production values are present", () => {
    configure({ APP_ENV: "development", GMAIL_INBOX_MODE: "manual", ...push });
    expect(getGmailInboxConfig()).toEqual({ mode: "manual" });
  });

  it("keeps production push validation and returns the exact resources", () => {
    configure({ APP_ENV: "production", GMAIL_INBOX_MODE: "push", ...push });
    expect(getGmailInboxConfig()).toEqual({
      mode: "push",
      topicName: push.GMAIL_PUBSUB_TOPIC,
      subscriptionName: push.GMAIL_PUBSUB_SUBSCRIPTION,
      pushServiceAccount: push.GMAIL_PUSH_SERVICE_ACCOUNT,
      pushAudience: push.GMAIL_PUSH_AUDIENCE,
    });
    expect(gmailInboxConfigurationProblem()).toBeNull();
  });

  it("still reports missing or foreign Pub/Sub resources in production push mode", () => {
    configure({ APP_ENV: "production", GMAIL_INBOX_MODE: "push" });
    expect(gmailInboxConfigurationProblem()).toMatch(/GMAIL_PUBSUB_TOPIC/);
    configure({ APP_ENV: "production", GMAIL_INBOX_MODE: "push", ...push, GMAIL_PUBSUB_SUBSCRIPTION: "projects/other-project/subscriptions/pacific-gmail-inbox-push" });
    expect(gmailInboxConfigurationProblem()).toMatch(/GMAIL_PUBSUB_SUBSCRIPTION/);
    configure({ APP_ENV: "production", GMAIL_INBOX_MODE: "push", ...push, GMAIL_PUSH_AUDIENCE: "http://crm.example.test/api/integrations/gmail/notifications" });
    expect(gmailInboxConfigurationProblem()).toMatch(/GMAIL_PUSH_AUDIENCE/);
  });

  it.each([
    ["production", "manual"],
    ["development", "push"],
  ])("rejects %s with %s delivery instead of choosing a fallback", (appEnv, mode) => {
    configure({ APP_ENV: appEnv, GMAIL_INBOX_MODE: mode, ...push });
    expect(() => getGmailInboxConfig()).toThrow(`Set GMAIL_INBOX_MODE to ${appEnv === "production" ? "push" : "manual"} for the ${appEnv} environment.`);
  });

  it.each([undefined, "", "Production", "preview", "test", " production"])("rejects APP_ENV %j", (appEnv) => {
    configure({ APP_ENV: appEnv, GMAIL_INBOX_MODE: "push", ...push });
    expect(() => getGmailInboxConfig()).toThrow("Set APP_ENV to development or production.");
    expect(gmailInboxConfigurationProblem()).toBe("Set APP_ENV to development or production.");
  });

  it.each([undefined, "", "Manual", " manual", "manual ", "pull"])("rejects development GMAIL_INBOX_MODE %j", (mode) => {
    configure({ APP_ENV: "development", GMAIL_INBOX_MODE: mode });
    expect(() => getGmailInboxConfig()).toThrow("Set GMAIL_INBOX_MODE to manual for the development environment.");
  });

  it.each([undefined, "", "PUSH", "push "])("rejects production GMAIL_INBOX_MODE %j", (mode) => {
    configure({ APP_ENV: "production", GMAIL_INBOX_MODE: mode, ...push });
    expect(() => getGmailInboxConfig()).toThrow("Set GMAIL_INBOX_MODE to push for the production environment.");
  });

  it("treats only a valid manual configuration as watchless", () => {
    configure({ APP_ENV: "development", GMAIL_INBOX_MODE: "manual" });
    expect(isManualGmailInbox()).toBe(true);
    configure({ APP_ENV: "production", GMAIL_INBOX_MODE: "push", ...push });
    expect(isManualGmailInbox()).toBe(false);
    // A misconfigured environment keeps push health checks instead of hiding an expired watch.
    configure({ APP_ENV: "production", GMAIL_INBOX_MODE: "manual" });
    expect(isManualGmailInbox()).toBe(false);
  });
});
