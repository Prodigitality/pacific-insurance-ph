import "server-only";

import type { GmailDeliveryPolicy, GmailSendAccess } from "./access";
import { parseRecipientHeader } from "./outbound-mime";

const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
export const GMAIL_SEND_TIMEOUT_MS = 45_000;
const MAX_SEND_RESPONSE_BYTES = 64 * 1024;
const PROVIDER_ID = /^[A-Za-z0-9_-]{1,256}$/;
/** A complete response with one of these statuses proves Gmail rejected the request. */
const REJECTED_STATUSES = new Set([400, 401, 403, 404, 413, 422, 429]);

export const GMAIL_SEND_ERROR_CODES = [
  "gmail_send_rejected",
  "gmail_send_timeout",
  "gmail_send_unknown",
  "gmail_send_invalid_response",
  "gmail_send_source_changed",
  "gmail_send_attachment_unavailable",
  "gmail_send_auth_required",
  "gmail_send_persistence_unavailable",
  "gmail_send_thread_mismatch",
  "gmail_send_recipient_not_allowed",
] as const;
export type GmailSendErrorCode = (typeof GMAIL_SEND_ERROR_CODES)[number];

/** Never carries request bytes, tokens, or provider response bodies. */
export class GmailSendError extends Error {
  constructor(
    public readonly outcome: "failed" | "unknown",
    public readonly code: GmailSendErrorCode,
    public readonly httpStatus: number | null = null,
  ) {
    super(code);
    this.name = "GmailSendError";
  }
}

export interface GmailSendResult {
  gmailMessageId: string;
  gmailThreadId: string;
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

async function readBounded(response: Response): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) throw new GmailSendError("unknown", "gmail_send_invalid_response", response.status);
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_SEND_RESPONSE_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new GmailSendError("unknown", "gmail_send_invalid_response", response.status);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, total);
}

const HEADER_FIELD = /^([\x21-\x39\x3b-\x7e]+):(.*)$/;
/** Headers that could address or impersonate beyond the reviewed From/To/CC envelope. */
const FORBIDDEN_HEADER = /^(bcc|sender|resent-.*)$/;

function notAllowed(): GmailSendError {
  return new GmailSendError("failed", "gmail_send_recipient_not_allowed");
}

/** Unfolds the top-level header block; malformed line structure fails closed. */
function topLevelHeaders(raw: Buffer): Map<string, string[]> {
  const end = raw.indexOf("\r\n\r\n");
  if (end < 0) throw notAllowed();
  const fields: [string, string][] = [];
  for (const line of raw.subarray(0, end).toString("latin1").split("\r\n")) {
    if (/[\r\n]/.test(line)) throw notAllowed();
    if (line.startsWith(" ") || line.startsWith("\t")) {
      const previous = fields.at(-1);
      if (!previous) throw notAllowed();
      previous[1] += line;
      continue;
    }
    const field = HEADER_FIELD.exec(line);
    if (!field) throw notAllowed();
    fields.push([field[1].toLowerCase(), field[2]]);
  }
  const headers = new Map<string, string[]>();
  for (const [name, value] of fields) headers.set(name, [...(headers.get(name) ?? []), value]);
  return headers;
}

/**
 * Development delivery guard, evaluated on the exact bytes about to be sent. Requires one From
 * matching the configured sender, one nonempty To, at most one CC, no BCC/Sender/Resent-* headers,
 * and every To/CC address on the allowlist. Unsafe recipients are rejected, never rewritten.
 */
function assertDeliveryAllowed(raw: Buffer, delivery: GmailDeliveryPolicy): void {
  if (delivery.environment === "production") return;
  if (delivery.allowedRecipients.length === 0) throw notAllowed();
  const headers = topLevelHeaders(raw);
  if ([...headers.keys()].some((name) => FORBIDDEN_HEADER.test(name))) throw notAllowed();
  const from = headers.get("from");
  const to = headers.get("to");
  const cc = headers.get("cc");
  if (from?.length !== 1 || to?.length !== 1 || (cc !== undefined && cc.length !== 1)) throw notAllowed();
  const sender = parseRecipientHeader(from[0]);
  if (!sender || sender.length !== 1 || sender[0] !== delivery.senderEmail) throw notAllowed();
  const toRecipients = parseRecipientHeader(to[0]);
  const ccRecipients = parseRecipientHeader(cc?.[0]);
  if (!toRecipients || toRecipients.length === 0 || !ccRecipients) throw notAllowed();
  const allowed = new Set(delivery.allowedRecipients);
  if ([...toRecipients, ...ccRecipients].some((address) => !allowed.has(address))) throw notAllowed();
}

/**
 * Dispatches exactly one POST to the fixed send endpoint. Never retries: Gmail offers no
 * idempotency key, so any response that does not prove rejection is reported as unknown.
 */
export async function sendGmailMessage(
  input: { raw: Buffer; threadId?: string },
  access: GmailSendAccess,
  fetchImpl: typeof fetch = fetch,
): Promise<GmailSendResult> {
  if (!access.accessToken) throw new GmailSendError("failed", "gmail_send_auth_required");
  if (input.threadId !== undefined && !PROVIDER_ID.test(input.threadId)) throw new GmailSendError("failed", "gmail_send_thread_mismatch");
  // Every caller, including invitations' direct MIME path, passes through here before the only fetch.
  assertDeliveryAllowed(input.raw, access.delivery);
  const body = JSON.stringify({ raw: input.raw.toString("base64url"), ...(input.threadId ? { threadId: input.threadId } : {}) });
  let response: Response;
  try {
    response = await fetchImpl(SEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${access.accessToken}`, "Content-Type": "application/json" },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(GMAIL_SEND_TIMEOUT_MS),
    });
  } catch (error) {
    throw new GmailSendError("unknown", isTimeout(error) ? "gmail_send_timeout" : "gmail_send_unknown");
  }
  if (!response.ok) {
    // Reading the error body is unnecessary: only the status decides the outcome.
    await response.body?.cancel().catch(() => undefined);
    if (REJECTED_STATUSES.has(response.status)) {
      throw new GmailSendError("failed", response.status === 401 ? "gmail_send_auth_required" : "gmail_send_rejected", response.status);
    }
    throw new GmailSendError("unknown", "gmail_send_unknown", response.status);
  }
  let bytes: Buffer;
  try {
    bytes = await readBounded(response);
  } catch (error) {
    if (error instanceof GmailSendError) throw error;
    throw new GmailSendError("unknown", isTimeout(error) ? "gmail_send_timeout" : "gmail_send_invalid_response", response.status);
  }
  let parsed: unknown;
  try { parsed = JSON.parse(bytes.toString("utf8")); }
  catch { throw new GmailSendError("unknown", "gmail_send_invalid_response", response.status); }
  if (!parsed || typeof parsed !== "object" || !("id" in parsed) || !("threadId" in parsed)
    || typeof parsed.id !== "string" || !PROVIDER_ID.test(parsed.id) || typeof parsed.threadId !== "string" || !PROVIDER_ID.test(parsed.threadId)) {
    throw new GmailSendError("unknown", "gmail_send_invalid_response", response.status);
  }
  return { gmailMessageId: parsed.id, gmailThreadId: parsed.threadId };
}
