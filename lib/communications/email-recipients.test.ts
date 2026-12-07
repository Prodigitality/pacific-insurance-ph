import { describe, expect, it } from "vitest";
import { EmailRecipientsError, isValidMailboxAddress, MAX_EMAIL_RECIPIENTS, normalizeEmailRecipients, type EmailRecipients } from "./email-recipients";

describe("normalizeEmailRecipients", () => {
  it("normalizes bare addresses, preserves entry order and gives To precedence", () => {
    const input = { toRecipients: [" A@example.test ", "a@example.test", "b@example.test"], ccRecipients: ["b@example.test", " C@example.test "] };
    expect(normalizeEmailRecipients(input)).toEqual({ toRecipients: ["a@example.test", "b@example.test"], ccRecipients: ["c@example.test"] });
    expect(input.toRecipients).toEqual([" A@example.test ", "a@example.test", "b@example.test"]);
  });

  it.each([
    [{ toRecipients: [], ccRecipients: ["a@example.test"] }, "toRecipients"],
    [{ toRecipients: ["not-an-address"], ccRecipients: [] }, "toRecipients"],
    [{ toRecipients: ["a@example.test"], ccRecipients: ["Name <b@example.test>"] }, "ccRecipients"],
    [{ toRecipients: ["a@example.test,b@example.test"], ccRecipients: [] }, "toRecipients"],
    [{ toRecipients: ["a@example.test"], ccRecipients: ["b@example.test; c@example.test"] }, "ccRecipients"],
    ...["\r", "\n", "\0", "\t", "\u007f"].map((control) => [{ toRecipients: ["a@example.test"], ccRecipients: [`b@example.test${control}`] }, "ccRecipients"]),
  ])("rejects every invalid token and identifies its field: %j", (input, field) => {
    expect(() => normalizeEmailRecipients(input as EmailRecipients)).toThrow(EmailRecipientsError);
    try { normalizeEmailRecipients(input as EmailRecipients); }
    catch (error) { expect(error).toMatchObject({ field }); }
  });

  it("does not discard a malformed duplicate token", () => {
    expect(() => normalizeEmailRecipients({ toRecipients: ["a@example.test"], ccRecipients: ["a@example.test\n"] })).toThrow(EmailRecipientsError);
  });

  it("allows 100 unique addresses combined and rejects 101 with the overflowing field", () => {
    const addresses = Array.from({ length: MAX_EMAIL_RECIPIENTS }, (_, index) => `r${index}@example.test`);
    expect(normalizeEmailRecipients({ toRecipients: addresses.slice(0, 50), ccRecipients: addresses.slice(50) })).toEqual({ toRecipients: addresses.slice(0, 50), ccRecipients: addresses.slice(50) });
    expect(() => normalizeEmailRecipients({ toRecipients: addresses, ccRecipients: ["overflow@example.test"] })).toThrow(expect.objectContaining({ field: "ccRecipients" }));
    expect(() => normalizeEmailRecipients({ toRecipients: [...addresses, "overflow@example.test"], ccRecipients: [] })).toThrow(expect.objectContaining({ field: "toRecipients" }));
    expect(normalizeEmailRecipients({ toRecipients: addresses, ccRecipients: addresses })).toEqual({ toRecipients: addresses, ccRecipients: [] });
  });

  it.each([
    { recipient: "a@example.test" },
    { toRecipients: ["a@example.test"] },
    { toRecipients: "a@example.test", ccRecipients: [] },
    { toRecipients: ["a@example.test"], ccRecipients: [], recipient: "other@example.test" },
    { toRecipients: ["a@example.test"], ccRecipients: [], recipientEmail: "other@example.test" },
    null,
  ])("fails closed with reload guidance for obsolete wire shapes: %j", (value) => {
    expect(() => normalizeEmailRecipients(value as unknown as EmailRecipients)).toThrow(/Reload.*review/);
  });
});

describe("isValidMailboxAddress", () => {
  it.each(["a@example.test", "A+tag@Example.test", `${"a".repeat(241)}@example.test`])("accepts a bounded bare address: %s", (value) => {
    expect(isValidMailboxAddress(value)).toBe(true);
  });
  it.each(["Name <a@example.test>", " a@example.test", "a@example.test\n", "a\u0001@example.test", "a@localhost", `${"a".repeat(242)}@example.test`, "a@-example.test"]) ("rejects malformed or overlength addresses: %j", (value) => {
    expect(isValidMailboxAddress(value)).toBe(false);
  });
});
