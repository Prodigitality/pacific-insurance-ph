/** Client-safe delivery envelope. Bare mailbox addresses only, never display-name headers. */
export type EmailRecipients = { toRecipients: string[]; ccRecipients: string[] };

export type EmailRecipientOption = { email: string; label: string; kind: "client" | "external" };

export const MAX_EMAIL_RECIPIENTS = 100;
const MAILBOX = /^[^\s@<>()[\]\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const CONTROL = /[\u0000-\u001f\u007f]/;

export class EmailRecipientsError extends Error {
  constructor(message: string, public readonly field: keyof EmailRecipients) {
    super(message);
    this.name = "EmailRecipientsError";
  }
}

export function isValidMailboxAddress(value: string): boolean {
  return value.length <= 254 && !CONTROL.test(value) && MAILBOX.test(value);
}

/** Validates every token before deduplication; To wins when an address also appears in CC. */
export function normalizeEmailRecipients(input: EmailRecipients): EmailRecipients {
  if (!input || typeof input !== "object" || "recipient" in input || "recipientEmail" in input
    || !Array.isArray(input.toRecipients) || !Array.isArray(input.ccRecipients)) {
    throw new EmailRecipientsError("This email uses an older recipient format. Reload it and review all To and CC recipients before sending.", "toRecipients");
  }
  const seen = new Set<string>();
  const normalize = (field: keyof EmailRecipients): string[] => {
    const result: string[] = [];
    for (const value of input[field]) {
      if (typeof value !== "string" || CONTROL.test(value) || !isValidMailboxAddress(value.trim())) {
        throw new EmailRecipientsError(`Enter a valid bare email address in ${field === "toRecipients" ? "To" : "CC"}.`, field);
      }
      const address = value.trim().toLowerCase();
      if (seen.has(address)) continue;
      seen.add(address);
      if (seen.size > MAX_EMAIL_RECIPIENTS) {
        throw new EmailRecipientsError(`Use no more than ${MAX_EMAIL_RECIPIENTS} recipients across To and CC.`, field);
      }
      result.push(address);
    }
    return result;
  };
  const toRecipients = normalize("toRecipients");
  if (!toRecipients.length) throw new EmailRecipientsError("Add at least one To recipient.", "toRecipients");
  return { toRecipients, ccRecipients: normalize("ccRecipients") };
}
