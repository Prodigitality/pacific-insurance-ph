import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { GMAIL_CALLBACK_PATH, getGmailConfig, gmailConfigurationProblem } from "./config";

// The test setup compiles the production public sender; these cases exercise production mode.
beforeEach(() => {
  vi.stubEnv("APP_ENV", "production");
  vi.stubEnv("DEV_GMAIL_ALLOWED_RECIPIENTS", "");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("GOOGLE_CLIENT_ID", "synthetic-client.apps.googleusercontent.com");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "synthetic-client-secret");
  vi.stubEnv("GOOGLE_REDIRECT_URI", `http://localhost:3000${GMAIL_CALLBACK_PATH}`);
  vi.stubEnv("GMAIL_SENDER_EMAIL", "admin@pacificinsuranceph.com");
  vi.stubEnv("GMAIL_TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 1).toString("base64"));
});

afterEach(() => vi.unstubAllEnvs());

describe("lazy server-only Gmail configuration", () => {
  it("accepts the agency mailbox, normalizes it, and carries no development allowlist", () => {
    vi.stubEnv("GMAIL_SENDER_EMAIL", " Admin@PacificInsurancePH.com ");
    expect(getGmailConfig()).toMatchObject({ environment: "production", senderEmail: "admin@pacificinsuranceph.com", allowedRecipients: [] });
    expect(getGmailConfig().encryptionKey.length).toBe(32);
    expect(gmailConfigurationProblem()).toBeNull();
  });

  it.each(["", "staging", "Production"])("requires an exact APP_ENV, rejecting %j", (value) => {
    vi.stubEnv("APP_ENV", value);
    expect(gmailConfigurationProblem()).toBe("Gmail setup requires APP_ENV to be development or production.");
  });

  it("refuses a development allowlist in production", () => {
    vi.stubEnv("DEV_GMAIL_ALLOWED_RECIPIENTS", "one@example.test");
    expect(() => getGmailConfig()).toThrow("permitted only in development");
  });

  it("requires the server sender to match the compiled public sender", () => {
    vi.stubEnv("APP_ENV", "development");
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("GOOGLE_REDIRECT_URI", `http://localhost:3010${GMAIL_CALLBACK_PATH}`);
    vi.stubEnv("DEV_GMAIL_ALLOWED_RECIPIENTS", "one@example.test");
    vi.stubEnv("GMAIL_SENDER_EMAIL", "qa.mailbox@example.test");
    expect(gmailConfigurationProblem()).toBe("GMAIL_SENDER_EMAIL must match NEXT_PUBLIC_GMAIL_SENDER_EMAIL.");
  });

  it.each(["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REDIRECT_URI", "GMAIL_SENDER_EMAIL", "GMAIL_TOKEN_ENCRYPTION_KEY"])("fails safely on missing %s at access time", (name) => {
    vi.stubEnv(name, "");
    expect(() => getGmailConfig()).toThrow(Error);
  });

  it.each([
    "not-a-url",
    "http://example.test/api/integrations/gmail/callback",
    "http://127.0.0.1:3000/api/integrations/gmail/callback",
    "https://example.test/wrong-callback",
    "https://example.test/api/integrations/gmail/callback?code=SECRET",
    "https://example.test/api/integrations/gmail/callback?",
    "https://example.test/api/integrations/gmail/callback#SECRET",
    "https://example.test/api/integrations/gmail/callback#",
    "https://user:SECRET@example.test/api/integrations/gmail/callback",
    "https://@example.test/api/integrations/gmail/callback",
  ])("rejects non-fixed or unsafe callbacks without echoing values: %s", (uri) => {
    vi.stubEnv("GOOGLE_REDIRECT_URI", uri);
    expect(() => getGmailConfig()).toThrow();
    expect(gmailConfigurationProblem()).not.toContain("SECRET");
    expect(gmailConfigurationProblem()).not.toContain(uri);
  });

  it("requires HTTPS even for localhost in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getGmailConfig()).toThrow(Error);
    vi.stubEnv("GOOGLE_REDIRECT_URI", `https://app.example.test${GMAIL_CALLBACK_PATH}`);
    expect(gmailConfigurationProblem()).toBeNull();
  });

  it("rejects a different configured mailbox without returning that address", () => {
    vi.stubEnv("GMAIL_SENDER_EMAIL", "private@other.test");
    expect(() => getGmailConfig()).toThrow(Error);
    expect(gmailConfigurationProblem()).not.toContain("private@other.test");
  });

  it.each([
    "not-base64",
    Buffer.alloc(31).toString("base64"),
    Buffer.alloc(33).toString("base64"),
    Buffer.alloc(32).toString("base64").replace(/=+$/, ""),
    `${Buffer.alloc(32).toString("base64")}!`,
  ])("rejects malformed or incorrectly sized encryption keys", (key) => {
    vi.stubEnv("GMAIL_TOKEN_ENCRYPTION_KEY", key);
    expect(() => getGmailConfig()).toThrow(Error);
    expect(gmailConfigurationProblem()).not.toContain(key);
  });
});
