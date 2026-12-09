import "server-only";
import { isValidMailboxAddress } from "@/lib/communications/email-recipients";
import { SENDER_MAILBOX } from "@/lib/communications/outbound-email.types";
import { approvedSenderMailbox, GMAIL_MODIFY_SCOPE, GMAIL_READ_SCOPE, type GmailEnvironment, type MailboxPolicy } from "./policy";

export const GMAIL_CALLBACK_PATH = "/api/integrations/gmail/callback";
export const GMAIL_BROWSER_COOKIE = "gmail_oauth_browser";
export const GMAIL_SCOPES = [
  "openid",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/gmail.send",
  GMAIL_READ_SCOPE,
  GMAIL_MODIFY_SCOPE,
];

/** Development Gmail runs only on this local origin; Preview and hosted deployments cannot use it. */
export const DEVELOPMENT_GMAIL_CALLBACK = `http://localhost:3010${GMAIL_CALLBACK_PATH}`;

export interface GmailConfig extends MailboxPolicy {
  environment: GmailEnvironment;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  senderEmail: string;
  /** Normalized development recipient allowlist; empty only in production. */
  allowedRecipients: string[];
  encryptionKey: Buffer;
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Gmail setup requires ${name}.`);
  return value;
}

function gmailEnvironment(): GmailEnvironment {
  const value = process.env.APP_ENV;
  if (value !== "development" && value !== "production") throw new Error("Gmail setup requires APP_ENV to be development or production.");
  return value;
}

/** Comma-separated bare addresses; any malformed entry fails the whole list. */
function developmentAllowlist(value: string): string[] {
  const entries = value.split(",").map((entry) => entry.trim().toLowerCase());
  if (entries.some((entry) => !isValidMailboxAddress(entry))) {
    throw new Error("DEV_GMAIL_ALLOWED_RECIPIENTS must list valid bare email addresses separated by commas.");
  }
  return [...new Set(entries)];
}

function productionCallback(redirectUri: string): void {
  let callback: URL;
  try {
    callback = new URL(redirectUri);
  } catch {
    throw new Error("Gmail setup requires a valid callback URL.");
  }
  const localDevelopment = process.env.NODE_ENV !== "production"
    && callback.hostname === "localhost";
  if (
    callback.pathname !== GMAIL_CALLBACK_PATH
    || callback.search !== "" || callback.hash !== ""
    || redirectUri.includes("?") || redirectUri.includes("#")
    || callback.username !== "" || callback.password !== ""
    || /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*@/i.test(redirectUri)
    || !(callback.protocol === "https:" || (callback.protocol === "http:" && localDevelopment))
  ) {
    throw new Error("Gmail setup requires the fixed Gmail callback path and a secure origin (HTTP is allowed only on local development).");
  }
}

/** Read on demand only: importing Gmail modules must not require deployment secrets. */
export function getGmailConfig(): GmailConfig {
  const environment = gmailEnvironment();
  const clientId = required("GOOGLE_CLIENT_ID");
  const clientSecret = required("GOOGLE_CLIENT_SECRET");
  const redirectUri = required("GOOGLE_REDIRECT_URI");
  const senderEmail = required("GMAIL_SENDER_EMAIL").toLowerCase();
  const encodedKey = required("GMAIL_TOKEN_ENCRYPTION_KEY");

  // The compiled public sender is what staff see and what payload hashes bind; the server must agree.
  if (senderEmail !== SENDER_MAILBOX) {
    throw new Error("GMAIL_SENDER_EMAIL must match NEXT_PUBLIC_GMAIL_SENDER_EMAIL.");
  }
  let allowedRecipients: string[] = [];
  if (environment === "production") {
    if (approvedSenderMailbox({ environment, senderEmail }) === null) {
      throw new Error("Gmail setup must use the approved agency mailbox.");
    }
    if (process.env.DEV_GMAIL_ALLOWED_RECIPIENTS?.trim()) {
      throw new Error("DEV_GMAIL_ALLOWED_RECIPIENTS is permitted only in development.");
    }
    productionCallback(redirectUri);
  } else {
    if (approvedSenderMailbox({ environment, senderEmail }) === null) {
      throw new Error("Development Gmail requires a separate controlled test mailbox outside the agency domain.");
    }
    const vercelEnv = process.env.VERCEL_ENV;
    if (vercelEnv !== undefined && vercelEnv !== "development") {
      throw new Error("Development Gmail is available only on local development, never in Preview or hosted deployments.");
    }
    if (redirectUri !== DEVELOPMENT_GMAIL_CALLBACK) {
      throw new Error(`Development Gmail requires the local callback ${DEVELOPMENT_GMAIL_CALLBACK}.`);
    }
    allowedRecipients = developmentAllowlist(required("DEV_GMAIL_ALLOWED_RECIPIENTS"));
  }

  const encryptionKey = Buffer.from(encodedKey, "base64");
  if (encryptionKey.length !== 32 || encryptionKey.toString("base64") !== encodedKey) {
    throw new Error("GMAIL_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  }
  return { environment, clientId, clientSecret, redirectUri, senderEmail, allowedRecipients, encryptionKey };
}

export function gmailConfigurationProblem(): string | null {
  try {
    getGmailConfig();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Gmail configuration is unavailable.";
  }
}
