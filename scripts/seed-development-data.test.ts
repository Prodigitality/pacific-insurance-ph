import { describe, expect, it } from "vitest";

import { buildMigrationManifest } from "./migration-manifest.mjs";
import {
  HISTORICAL_CLIENT_EMAILS, HISTORICAL_CONTACT_EMAILS, HISTORICAL_GROUP_MEMBERS, LIBRARY_FIXTURES, PERSON_FIELDS, QA_USERS,
  SYNTHETIC_NOTE, classifyPersonRow, deterministicUuid, fixturePasswords, isSyntheticEmail, patchApplied, planAuthFixture,
  planMailboxPolicy, resolveDevelopmentMailbox, syntheticClientPatch, syntheticContactPatch, syntheticGroupMemberPatch,
  syntheticGroupPatch, syntheticPaymentChannelPatch, syntheticPdf,
} from "./seed-development-data.mjs";

describe("historical seed rewrite", () => {
  const cases = [
    ["clients", syntheticClientPatch("noel.delapaz@lead.demo"), ["first_name", "last_name", "email", "mobile_number", "notes"]],
    ["external_contacts", syntheticContactPatch("thea.opura@pacificcross.com.ph"), ["name", "email", "notes"]],
    ["group_accounts", syntheticGroupPatch("Isla Grande Resorts"), ["name", "notes"]],
    ["group_members", syntheticGroupMemberPatch("Meridian Tech Solutions", "Paulo Mendoza"), ["full_name", "first_name", "last_name", "email", "notes"]],
    ["payment_channels", syntheticPaymentChannelPatch("BPI Corporate Current"), ["label", "account_name", "account_number"]],
  ] as const;

  it.each(cases)("%s: writes every person field, clearing the ones it does not replace", (table, patch, replaced) => {
    expect(Object.keys(patch).sort()).toEqual([...PERSON_FIELDS[table]].sort());
    for (const [field, value] of Object.entries(patch)) {
      if ((replaced as readonly string[]).includes(field)) expect(value).not.toBeNull();
      else expect(value).toBeNull();
    }
  });

  it("clears realistic member identity, birth, beneficiary and health fields", () => {
    const patch = syntheticGroupMemberPatch("Isla Grande Resorts", "Nadia Ocampo");
    for (const field of ["birth_date", "place_of_birth", "civil_status", "nationality", "philhealth_member", "beneficiary_name",
      "beneficiary_birth_date", "mobile_number", "landline_number", "address", "middle_initial", "gender"]) {
      expect(patch).toHaveProperty(field, null);
    }
  });

  it("replaces every value with a visibly synthetic, unique reserved address", () => {
    const patches = [
      ...HISTORICAL_CLIENT_EMAILS.map(syntheticClientPatch),
      ...HISTORICAL_CONTACT_EMAILS.map(syntheticContactPatch),
      ...HISTORICAL_GROUP_MEMBERS.map((m) => syntheticGroupMemberPatch(m.group, m.name)),
    ];
    const emails = patches.map((p) => p.email as string);
    expect(new Set(emails).size).toBe(emails.length);
    expect(emails.every((e) => e.endsWith("@example.invalid"))).toBe(true);
    expect(patches.every((p) => p.notes === SYNTHETIC_NOTE)).toBe(true);
    expect(syntheticPaymentChannelPatch("Pacific GCash for Business").account_number).toBe("DEV-0000-0001");
  });

  it("refuses to build a patch for a record that is not a historical seed", () => {
    expect(() => syntheticClientPatch("someone@client.demo")).toThrow();
    expect(() => syntheticGroupMemberPatch("Isla Grande Resorts", "Paulo Mendoza")).toThrow();
  });

  it("detects a rewrite that did not stick", () => {
    const patch = syntheticContactPatch("newbiz@pacificcross.com.ph");
    expect(patchApplied(patch, { ...patch })).toBe(true);
    expect(patchApplied(patch, { ...patch, phone: "+63 917 000 1111" })).toBe(false);
    expect(patchApplied(patch, { ...patch, phone: undefined })).toBe(true);
  });
});

describe("person-row classification", () => {
  it("recognises historical seeds by their identifiers", () => {
    expect(classifyPersonRow("clients", { first_name: "John", email: "john.santos@lead.demo" })).toBe("historical");
    expect(classifyPersonRow("group_members", { full_name: "Gabriel Reyes" }, { groupName: "Craft & Co. Manila" })).toBe("historical");
    expect(classifyPersonRow("group_members", { full_name: "Gabriel Reyes" }, { groupName: "Other Co" })).toBe("unknown");
  });

  it("accepts rewritten seeds and labelled QA records", () => {
    expect(classifyPersonRow("clients", syntheticClientPatch("john.santos@lead.demo"))).toBe("synthetic");
    expect(classifyPersonRow("clients", { first_name: "QA OCT2", email: "qa-oct2-x@example.invalid" })).toBe("synthetic");
    expect(classifyPersonRow("travelers", { full_name: "QA DEV Traveler", id_number: "X" })).toBe("synthetic");
    expect(classifyPersonRow("payment_channels", syntheticPaymentChannelPatch("BDO Collections"))).toBe("synthetic");
  });

  it("flags anything else as possibly real", () => {
    expect(classifyPersonRow("clients", { first_name: "Maria", email: "maria@example.invalid" })).toBe("unknown");
    expect(classifyPersonRow("clients", { first_name: "QA Lead", email: "real.person@gmail.com" })).toBe("unknown");
    expect(classifyPersonRow("dependents", { full_name: "Juan Dela Cruz", email: null })).toBe("unknown");
    expect(classifyPersonRow("travelers", { full_name: "Ana Reyes" })).toBe("unknown");
    expect(classifyPersonRow("payment_channels", { label: "QA channel", account_number: "BPI 1234" })).toBe("unknown");
  });

  it("treats only explicitly allowlisted controlled recipients as synthetic beyond reserved domains", () => {
    const row = { first_name: "QA DEV", email: "qa.box@gmail.com" };
    expect(classifyPersonRow("clients", row)).toBe("unknown");
    expect(classifyPersonRow("clients", row, { allowlist: new Set(["qa.box@gmail.com"]) })).toBe("synthetic");
    expect(isSyntheticEmail("one@example.test")).toBe(true);
    expect(isSyntheticEmail("thea.opura@pacificcross.com.ph")).toBe(false);
  });
});

describe("QA actors", () => {
  const owner = QA_USERS[0];
  const tagged = { id: "u1", app_metadata: { dev_fixture: "seed-development", fixture_key: "owner" } };

  it("covers the four requested roles on reserved addresses", () => {
    expect(QA_USERS.map((u) => [u.email, u.role])).toEqual([
      ["qa-owner@example.invalid", "Owner"], ["qa-admin@example.invalid", "Admin"],
      ["qa-staff@example.invalid", "Assistant"], ["qa-agent@example.invalid", "Viewer"],
    ]);
  });

  it("creates when absent and refreshes only its own tagged account", () => {
    expect(planAuthFixture({ fixture: owner, authUser: null, publicRow: null })).toEqual({ action: "create" });
    expect(planAuthFixture({ fixture: owner, authUser: tagged, publicRow: { id: "u1" } })).toEqual({ action: "update", id: "u1" });
  });

  it("aborts on any account it did not create", () => {
    expect(() => planAuthFixture({ fixture: owner, authUser: { id: "u1", app_metadata: {} }, publicRow: null })).toThrow(/not a seed-development fixture/);
    expect(() => planAuthFixture({ fixture: owner, authUser: { ...tagged, app_metadata: { dev_fixture: "seed-development", fixture_key: "admin" } }, publicRow: null })).toThrow();
    expect(() => planAuthFixture({ fixture: owner, authUser: tagged, publicRow: { id: "other" } })).toThrow(/different account/);
    expect(() => planAuthFixture({ fixture: owner, authUser: null, publicRow: { id: "u9" } })).toThrow(/without a seeded Auth account/);
  });

  it("requires four separate passwords without echoing them", () => {
    const env = { DEV_SEED_OWNER_PASSWORD: "owner-password-1", DEV_SEED_ADMIN_PASSWORD: "admin-password-1", DEV_SEED_STAFF_PASSWORD: "staff-password-1", DEV_SEED_AGENT_PASSWORD: "agent-password-1" };
    expect(fixturePasswords(env).agent).toBe("agent-password-1");
    expect(() => fixturePasswords({ ...env, DEV_SEED_AGENT_PASSWORD: undefined })).toThrow("Missing env: DEV_SEED_AGENT_PASSWORD.");
    expect(() => fixturePasswords({ ...env, DEV_SEED_ADMIN_PASSWORD: "owner-password-1" })).toThrow(/own password/);
    try {
      fixturePasswords({ ...env, DEV_SEED_STAFF_PASSWORD: "short" });
      expect.unreachable();
    } catch (error) {
      expect(String(error)).not.toContain("short");
    }
  });
});

describe("development mailbox policy", () => {
  const box = "qa.box@gmail.com";

  it("is unconfigured, not invented, when no sender is set", () => {
    expect(resolveDevelopmentMailbox({})).toEqual({ mailbox: null, configured: false });
  });

  it("fails closed on partial, mismatched or agency configuration", () => {
    expect(() => resolveDevelopmentMailbox({ NEXT_PUBLIC_GMAIL_SENDER_EMAIL: box })).toThrow();
    expect(() => resolveDevelopmentMailbox({ GMAIL_SENDER_EMAIL: box })).toThrow();
    expect(() => resolveDevelopmentMailbox({ NEXT_PUBLIC_GMAIL_SENDER_EMAIL: box, GMAIL_SENDER_EMAIL: "other@gmail.com" })).toThrow();
    const agency = "admin@pacificinsuranceph.com";
    expect(() => resolveDevelopmentMailbox({ NEXT_PUBLIC_GMAIL_SENDER_EMAIL: agency, GMAIL_SENDER_EMAIL: agency })).toThrow();
    expect(resolveDevelopmentMailbox({ NEXT_PUBLIC_GMAIL_SENDER_EMAIL: box, GMAIL_SENDER_EMAIL: box })).toEqual({ mailbox: box, configured: true });
  });

  const production = { mailbox_email: "admin@pacificinsuranceph.com", push_subscription: "projects/p/subscriptions/s" };
  const unconfigured = { mailbox: null, configured: false };
  const configured = { mailbox: box, configured: true };

  it("without a mailbox leaves the identity alone, disables push and stays pending", () => {
    expect(planMailboxPolicy({ policy: production, mailbox: unconfigured, gmailHistory: 0 }))
      .toEqual({ update: { push_subscription: null }, pending: true });
    expect(planMailboxPolicy({ policy: { ...production, push_subscription: null }, mailbox: unconfigured, gmailHistory: 0 }))
      .toEqual({ update: null, pending: true });
  });

  it("repoints to the configured mailbox only before any Gmail history", () => {
    expect(planMailboxPolicy({ policy: production, mailbox: configured, gmailHistory: 0 }))
      .toEqual({ update: { mailbox_email: box, push_subscription: null }, pending: false });
    expect(() => planMailboxPolicy({ policy: production, mailbox: configured, gmailHistory: 1 })).toThrow();
    expect(() => planMailboxPolicy({ policy: production, mailbox: unconfigured, gmailHistory: 1 })).toThrow();
  });

  it("accepts existing history only when it already belongs to the configured mailbox", () => {
    expect(planMailboxPolicy({ policy: { mailbox_email: box, push_subscription: null }, mailbox: configured, gmailHistory: 3 }))
      .toEqual({ update: null, pending: false });
    expect(() => planMailboxPolicy({ policy: { mailbox_email: box, push_subscription: "projects/p/subscriptions/s" }, mailbox: configured, gmailHistory: 3 })).toThrow();
  });
});

describe("synthetic files", () => {
  it("builds a PDF whose xref offsets point at its objects", () => {
    const pdf = syntheticPdf("QA DEV (test) file").toString("latin1");
    expect(pdf.startsWith("%PDF-1.4\n")).toBe(true);
    const xrefAt = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(pdf)![1]);
    expect(pdf.slice(xrefAt, xrefAt + 4)).toBe("xref");
    const offsets = [...pdf.slice(xrefAt).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((offset, i) => expect(pdf.slice(offset, offset + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    expect(pdf).toContain("SYNTHETIC DEVELOPMENT FIXTURE");
  });

  it("derives stable, distinct storage keys", () => {
    expect(deterministicUuid("a")).toBe(deterministicUuid("a"));
    expect(deterministicUuid("a")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Set(LIBRARY_FIXTURES.map((f) => f.filePath)).size).toBe(LIBRARY_FIXTURES.length);
  });
});

describe("migration replay manifest", () => {
  const entry = (n: number) => ({ file: `${String(n).padStart(4, "0")}_step.sql`, contents: `-- ${n}` });
  const range = (to: number) => Array.from({ length: to }, (_, i) => i + 1).filter((n) => n !== 41).map(entry);

  it("orders numerically across the reserved 0041 gap and stops at --through", () => {
    const manifest = buildMigrationManifest([...range(45)].reverse(), { through: 43 });
    expect(manifest.map((m) => m.number)).toEqual([...Array.from({ length: 40 }, (_, i) => i + 1), 42, 43]);
    expect(manifest[0].sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuses missing, duplicate or reserved numbers", () => {
    expect(() => buildMigrationManifest(range(45).filter((e) => !e.file.startsWith("0043")))).toThrow("Migration 0043 is missing.");
    expect(() => buildMigrationManifest([...range(45), entry(41)])).toThrow(/reserved/);
    expect(() => buildMigrationManifest([...range(45), { file: "0044_other.sql", contents: "" }])).toThrow(/Duplicate/);
  });
});
