/**
 * Pure data and decisions for scripts/seed-development.mjs. No I/O, no network.
 *
 * Historical identifiers are copied from the replayed migrations (0009, 0013, 0014, 0015, 0016,
 * 0019, 0022) so a development database built from them can be rewritten to visibly synthetic
 * values in place: ids and foreign keys (renewal rules, group links, payments) are preserved.
 */
import { createHash } from "node:crypto";

import { assertPublicSender } from "../lib/runtime-environment.mjs";

/** Tag carried by every fixture this seed owns: Auth app_metadata, notes, document names. */
export const FIXTURE_MARKER = "seed-development";
export const fixtureNote = (key) => `Synthetic development fixture. [dev-fixture:${FIXTURE_MARKER}:${key}]`;
export const SYNTHETIC_NOTE = "Synthetic development record; historical seed rewritten by scripts/seed-development.mjs.";

/* ---------- historical seeds (migration order) ---------- */

/** 0013 leads, 0014 clients, 0016 group primary contacts. */
export const HISTORICAL_CLIENT_EMAILS = Object.freeze([
  "john.santos@lead.demo", "anna.cruz@lead.demo", "kevin.lao@lead.demo", "maria.cruz@lead.demo",
  "tonio.reyes@lead.demo", "rita.gonzales@lead.demo", "robert.lim@lead.demo", "carla.mendez@lead.demo",
  "daniel.yu@lead.demo", "grace.tan@lead.demo", "marco.cua@lead.demo", "patricia.lim@lead.demo",
  "allan.ong@lead.demo", "bianca.sy@lead.demo", "noel.delapaz@lead.demo",
  "ramon.velasco@client.demo", "sofia.reyes@client.demo", "miguel.torres@client.demo", "grace.castillo@client.demo",
  "cristina.flores@client.demo", "edgar.domingo@client.demo", "liza.gomez@client.demo", "renato.dizon@client.demo",
  "teresa.mendoza@client.demo", "roberto.pascual@client.demo", "katrina.bautista@client.demo",
  "hannah.villamor@client.demo", "oliver.chua@client.demo", "carmela.tan@client.demo",
  "regina.ateneo@group.demo", "hector.salazar@group.demo", "camille.herrera@group.demo",
]);

/** 0009 placeholders (deactivated by 0022) and the 0022 Pacific Cross directory. Renewal rules link to these ids. */
export const HISTORICAL_CONTACT_EMAILS = Object.freeze([
  "tsm@pacificcross.example", "claims@pacificcross.example",
  "glynne.cortes@pacificcross.com.ph", "edzen_almario@pacificcross.com.ph", "newbiz@pacificcross.com.ph",
  "luzon.support@pacificcross.com.ph", "thea.opura@pacificcross.com.ph", "joanna_salting@pacificcross.com.ph",
  "renewal_telemarketer@pacificcross.com.ph", "client_services@pacificcross.com.ph", "claims@pacificcross.com.ph",
  "marianina_javier@pacificcross.com.ph", "nepthale_llagas@pacificcross.com.ph", "roseanne.llaga@pacificcross.com",
]);

/** 0016 groups and their rosters, keyed by (group, member name). */
export const HISTORICAL_GROUP_NAMES = Object.freeze(["Meridian Tech Solutions", "Isla Grande Resorts", "Craft & Co. Manila"]);
export const HISTORICAL_GROUP_MEMBERS = Object.freeze([
  ["Meridian Tech Solutions", "Regina Ateneo"], ["Meridian Tech Solutions", "Paulo Mendoza"],
  ["Meridian Tech Solutions", "Celine Mendoza"], ["Meridian Tech Solutions", "Arturo Villanueva"],
  ["Meridian Tech Solutions", "Beatriz Cordova"], ["Meridian Tech Solutions", "Enzo Fuentes"],
  ["Meridian Tech Solutions", "Marisol Fuentes"], ["Meridian Tech Solutions", "Aurora Del Rosario"],
  ["Isla Grande Resorts", "Hector Salazar"], ["Isla Grande Resorts", "Nadia Ocampo"], ["Isla Grande Resorts", "Vince Trinidad"],
  ["Craft & Co. Manila", "Camille Herrera"], ["Craft & Co. Manila", "Gabriel Reyes"],
].map(([group, name]) => Object.freeze({ group, name })));

/** 0019 channels: account numbers look real, so they are replaced, not just relabelled. */
export const HISTORICAL_PAYMENT_CHANNEL_LABELS = Object.freeze(["Pacific GCash for Business", "BPI Corporate Current", "BDO Collections"]);
export const HISTORICAL_ACCOUNT_NUMBERS = Object.freeze(["0917 888 2100", "BPI · 1234-5678-90", "BDO · 0055-2211-88"]);

/** 0014/0015 carrier identifiers, keyed by their seed notes tag. */
export const HISTORICAL_POLICY_TAGS = Object.freeze(["seed:pol-1", "seed:pol-2", "seed:pol-3", "seed:pol-4", "seed:pol-5", "seed:pol-6"]);
export const HISTORICAL_OR_TAGS = Object.freeze({ "seed:pay-3": "seed:com-1", "seed:pay-7": "seed:com-2" });

const nn = (index) => String(index + 1).padStart(2, "0");

/**
 * Every person-bearing column of the tables historical seeds or later staff entries populate,
 * taken from the replayed schema through 0080. A rewrite sets each listed column, so nothing
 * realistic survives in a column the patch forgot. Keys, links, product/plan, status and dates
 * that workflows depend on are retained. dependents and travelers have no historical INSERT; any
 * row there must already be visibly synthetic or the seed aborts.
 */
export const PERSON_FIELDS = Object.freeze({
  clients: ["first_name", "last_name", "email", "mobile_number", "address", "date_of_birth", "gender", "notes"],
  dependents: ["full_name", "email", "mobile_number", "date_of_birth", "gender", "notes"],
  travelers: ["full_name", "date_of_birth", "gender", "nationality", "id_type", "id_number", "contact_number",
    "beneficiary_name", "beneficiary_relation", "beneficiary_birthdate", "beneficiary_contact"],
  group_members: ["full_name", "first_name", "last_name", "middle_initial", "email", "mobile_number", "landline_number",
    "address", "birth_date", "place_of_birth", "civil_status", "nationality", "gender", "philhealth_member",
    "beneficiary_name", "beneficiary_birth_date", "notes"],
  group_accounts: ["name", "address", "notes"],
  external_contacts: ["name", "email", "phone", "notes"],
  payment_channels: ["label", "account_name", "account_number"],
});

/** @param {keyof typeof PERSON_FIELDS} table @param {Record<string, string | null>} values */
function personPatch(table, values) {
  /** @type {Record<string, string | null>} */
  const patch = Object.fromEntries(PERSON_FIELDS[table].map((field) => [field, null]));
  for (const [field, value] of Object.entries(values)) {
    if (!(field in patch)) throw new Error(`${table}.${field} is not a person field.`);
    patch[field] = value;
  }
  return patch;
}

/** @param {string} email historical address */
export function syntheticClientPatch(email) {
  const index = HISTORICAL_CLIENT_EMAILS.indexOf(email);
  if (index < 0) throw new Error("Not a historical seed client.");
  const kind = email.endsWith("@lead.demo") ? "lead" : email.endsWith("@client.demo") ? "client" : "group-contact";
  const label = { lead: "Lead", client: "Client", "group-contact": "Group Contact" }[kind];
  return personPatch("clients", {
    first_name: "Synthetic",
    last_name: `${label} ${nn(index)}`,
    email: `seed-${kind}-${nn(index)}@example.invalid`,
    mobile_number: `+63 000 000 ${String(index + 1).padStart(4, "0")}`,
    notes: SYNTHETIC_NOTE,
  });
}

/** Organization, role, department, type, status and dates stay: routing and renewal rules depend on them. */
export function syntheticContactPatch(email) {
  const index = HISTORICAL_CONTACT_EMAILS.indexOf(email);
  if (index < 0) throw new Error("Not a historical seed contact.");
  return personPatch("external_contacts", {
    name: `Synthetic Carrier Contact ${nn(index)}`, email: `carrier-contact-${nn(index)}@example.invalid`, notes: SYNTHETIC_NOTE,
  });
}

export function syntheticGroupPatch(name) {
  const index = HISTORICAL_GROUP_NAMES.indexOf(name);
  if (index < 0) throw new Error("Not a historical seed group.");
  return personPatch("group_accounts", { name: `Synthetic Group ${nn(index)}`, notes: SYNTHETIC_NOTE });
}

export function syntheticGroupMemberPatch(group, name) {
  const index = HISTORICAL_GROUP_MEMBERS.findIndex((m) => m.group === group && m.name === name);
  if (index < 0) throw new Error("Not a historical seed group member.");
  return personPatch("group_members", {
    full_name: `Synthetic Member ${nn(index)}`, first_name: "Synthetic", last_name: `Member ${nn(index)}`,
    email: `group-member-${nn(index)}@example.invalid`, notes: SYNTHETIC_NOTE,
  });
}

export function syntheticPaymentChannelPatch(label) {
  const index = HISTORICAL_PAYMENT_CHANNEL_LABELS.indexOf(label);
  if (index < 0) throw new Error("Not a historical seed payment channel.");
  return personPatch("payment_channels", {
    label: `Synthetic payment channel ${nn(index)}`, account_name: "Synthetic Payee (development only)", account_number: `DEV-0000-00${nn(index)}`,
  });
}

/** True when every field of `patch` reads back exactly as written. */
export const patchApplied = (patch, row) => Object.entries(patch).every(([field, value]) => (row?.[field] ?? null) === value);

export const syntheticPolicyNumber = (tag) => `DEV-POL-${tag.replace(/^seed:pol-/, "").padStart(4, "0")}`;
export const syntheticOrNumber = (paymentTag) => `DEV-OR-${paymentTag.replace(/^seed:pay-/, "").padStart(4, "0")}`;

/* ---------- synthetic addresses ---------- */

const RESERVED_DOMAINS = Object.freeze({ "example.com": true, "example.net": true, "example.org": true });

/**
 * Reserved (RFC 2606/6761) addresses can never reach a person; explicitly allowlisted controlled
 * recipients are the only other development addresses permitted.
 * @param {string} email @param {ReadonlySet<string>} [allowlist]
 */
export function isSyntheticEmail(email, allowlist = new Set()) {
  const value = email.trim().toLowerCase();
  if (allowlist.has(value)) return true;
  const domain = value.slice(value.lastIndexOf("@") + 1);
  return Object.hasOwn(RESERVED_DOMAINS, domain) || /(^|\.)(invalid|test|example)$/.test(domain);
}

/** @param {string | undefined} raw comma-separated DEV_GMAIL_ALLOWED_RECIPIENTS */
export function parseRecipientAllowlist(raw) {
  return new Set((raw ?? "").split(",").map((v) => v.trim().toLowerCase()).filter(Boolean));
}

/* ---------- person rows ---------- */

const LABELLED = /^(QA|Synthetic)\b/;
const NAME_FIELD = Object.freeze({
  clients: "first_name", dependents: "full_name", travelers: "full_name", group_members: "full_name",
  group_accounts: "name", external_contacts: "name", payment_channels: "label",
});

/**
 * Historical: a migration seed this script rewrites by its identifier. Synthetic: visibly labelled
 * ("QA …"/"Synthetic …") with only reserved-domain email, and DEV- account numbers. Anything else is
 * unknown, possibly real personal data, which the seed refuses to touch or work around.
 * @param {keyof typeof PERSON_FIELDS} table @param {Record<string, any>} row
 * @param {{ groupName?: string, allowlist?: ReadonlySet<string> }} [context] the member's group name, for
 *   group_members; allowlisted controlled recipients count as synthetic addresses
 * @returns {'historical' | 'synthetic' | 'unknown'}
 */
export function classifyPersonRow(table, row, { groupName, allowlist } = {}) {
  const historical = {
    clients: () => HISTORICAL_CLIENT_EMAILS.includes(row.email),
    external_contacts: () => HISTORICAL_CONTACT_EMAILS.includes(row.email),
    group_accounts: () => HISTORICAL_GROUP_NAMES.includes(row.name),
    group_members: () => HISTORICAL_GROUP_MEMBERS.some((m) => m.group === groupName && m.name === row.full_name),
    payment_channels: () => HISTORICAL_PAYMENT_CHANNEL_LABELS.includes(row.label),
  }[table];
  if (historical?.()) return "historical";
  const labelled = LABELLED.test(String(row[NAME_FIELD[table]] ?? ""));
  const emailSafe = row.email == null || String(row.email).trim() === "" || isSyntheticEmail(String(row.email), allowlist);
  const accountSafe = table !== "payment_channels" || /^DEV-/.test(String(row.account_number ?? ""));
  return labelled && emailSafe && accountSafe ? "synthetic" : "unknown";
}

/* ---------- mailbox policy ---------- */

/**
 * The controlled development mailbox, or null when none is configured. Public and server values
 * must both be present and equal; a partial configuration fails closed.
 * @param {Record<string, string | undefined>} env
 * @returns {{ mailbox: string | null, configured: boolean }}
 */
export function resolveDevelopmentMailbox(env) {
  const publicSender = env.NEXT_PUBLIC_GMAIL_SENDER_EMAIL?.trim();
  const serverSender = env.GMAIL_SENDER_EMAIL?.trim();
  if (!publicSender && !serverSender) return { mailbox: null, configured: false };
  if (!publicSender || !serverSender) {
    throw new Error("NEXT_PUBLIC_GMAIL_SENDER_EMAIL and GMAIL_SENDER_EMAIL must both be set to the controlled test mailbox, or both left unset.");
  }
  const mailbox = assertPublicSender({ appEnv: "development", senderEmail: publicSender });
  if (serverSender !== mailbox) throw new Error("GMAIL_SENDER_EMAIL must equal NEXT_PUBLIC_GMAIL_SENDER_EMAIL.");
  return { mailbox, configured: true };
}

/**
 * Decides the 0080 policy change. Without a configured mailbox the policy mailbox is left as is
 * (Gmail stays unconfigured and fail-closed); only the push subscription is cleared. Any Gmail
 * connection or history is accepted solely when it already belongs to the configured test mailbox
 * with push disabled; anything else predates the controlled mailbox and aborts.
 * @param {{ policy: { mailbox_email: string, push_subscription: string | null },
 *   mailbox: { mailbox: string | null, configured: boolean }, gmailHistory: number }} input
 * @returns {{ update: { mailbox_email?: string, push_subscription: null } | null, pending: boolean }}
 */
export function planMailboxPolicy({ policy, mailbox, gmailHistory }) {
  const settled = mailbox.configured && policy.mailbox_email === mailbox.mailbox && policy.push_subscription === null;
  if (gmailHistory > 0 && !settled) {
    throw new Error("Gmail connection or history exists that does not belong to the configured development mailbox.");
  }
  if (mailbox.configured && policy.mailbox_email !== mailbox.mailbox) {
    return { update: { mailbox_email: mailbox.mailbox, push_subscription: null }, pending: false };
  }
  return { update: policy.push_subscription === null ? null : { push_subscription: null }, pending: !mailbox.configured };
}

/* ---------- QA actors ---------- */

export const QA_USERS = Object.freeze([
  { key: "owner", email: "qa-owner@example.invalid", role: "Owner", fullName: "QA Owner (synthetic)", passwordEnv: "DEV_SEED_OWNER_PASSWORD" },
  { key: "admin", email: "qa-admin@example.invalid", role: "Admin", fullName: "QA Admin (synthetic)", passwordEnv: "DEV_SEED_ADMIN_PASSWORD" },
  { key: "staff", email: "qa-staff@example.invalid", role: "Assistant", fullName: "QA Staff (synthetic)", passwordEnv: "DEV_SEED_STAFF_PASSWORD" },
  { key: "agent", email: "qa-agent@example.invalid", role: "Viewer", fullName: "QA Agent (synthetic)", passwordEnv: "DEV_SEED_AGENT_PASSWORD" },
].map((u) => Object.freeze(u)));

export const QA_PASSWORD_ENVS = QA_USERS.map((u) => u.passwordEnv);

/**
 * Separate, untracked passwords per actor. Errors name variables, never values.
 * @param {Record<string, string | undefined>} env @returns {Record<string, string>} by fixture key
 */
export function fixturePasswords(env) {
  const missing = QA_USERS.filter((u) => !env[u.passwordEnv]).map((u) => u.passwordEnv);
  if (missing.length) throw new Error(`Missing env: ${missing.join(", ")}.`);
  const short = QA_USERS.filter((u) => env[u.passwordEnv].length < 12).map((u) => u.passwordEnv);
  if (short.length) throw new Error(`Passwords must be at least 12 characters: ${short.join(", ")}.`);
  if (new Set(QA_USERS.map((u) => env[u.passwordEnv])).size !== QA_USERS.length) {
    throw new Error("Each QA actor needs its own password.");
  }
  return Object.fromEntries(QA_USERS.map((u) => [u.key, env[u.passwordEnv]]));
}

/**
 * Decides whether a QA actor may be created or refreshed. Any account this seed did not create
 * (no fixture tag) is a collision: the run aborts instead of taking it over or resetting it.
 * @param {{ fixture: { key: string, email: string },
 *   authUser: { id: string, email?: string, app_metadata?: Record<string, unknown> } | null,
 *   publicRow: { id: string } | null }} input
 * @returns {{ action: 'create' } | { action: 'update', id: string }}
 */
export function planAuthFixture({ fixture, authUser, publicRow }) {
  if (authUser) {
    const meta = authUser.app_metadata ?? {};
    if (meta.dev_fixture !== FIXTURE_MARKER || meta.fixture_key !== fixture.key) {
      throw new Error(`${fixture.email} already exists and is not a ${FIXTURE_MARKER} fixture.`);
    }
    if (publicRow && publicRow.id !== authUser.id) throw new Error(`${fixture.email} has a CRM row for a different account.`);
    return { action: "update", id: authUser.id };
  }
  if (publicRow) throw new Error(`${fixture.email} has a CRM row without a seeded Auth account.`);
  return { action: "create" };
}

/** A row this seed owns carries its fixture note; anything else under the same key is a collision. */
export const isOwnedFixture = (notes, key) => typeof notes === "string" && notes.includes(`[dev-fixture:${FIXTURE_MARKER}:${key}]`);

/* ---------- files ---------- */

/** Stable, name-derived UUID (RFC 4122 layout, version 5 nibble) for idempotent storage keys. */
export function deterministicUuid(key) {
  const h = createHash("sha256").update(`pacific-insurance-ph:${FIXTURE_MARKER}:${key}`).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Minimal one-page PDF stating it is synthetic. Never derived from a carrier or client file.
 * @param {string} title printable ASCII
 * @returns {Buffer}
 */
export function syntheticPdf(title) {
  if (!/^[\x20-\x7e]{1,120}$/.test(title)) throw new Error("PDF title must be short printable ASCII.");
  const text = `SYNTHETIC DEVELOPMENT FIXTURE - ${title} - not a carrier or client document`.replace(/[\\()]/g, "\\$&");
  const stream = `BT /F1 11 Tf 54 720 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const offset = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/** Carrier-library slots one Select application flow needs (Step 5 pickers and carrier form match). */
export const LIBRARY_PRODUCT = Object.freeze({ name: "Select", versionSourceKey: "select-2025-11-01" });
export const LIBRARY_FIXTURES = Object.freeze([
  { key: "select-application-0-70", documentType: "Application Form", ageBand: "0-70", documentName: "QA DEV Synthetic Select Application Form (0-70)" },
  { key: "select-application-71-100", documentType: "Application Form", ageBand: "71-100", documentName: "QA DEV Synthetic Select Application Form (71-100)" },
  { key: "select-brochure", documentType: "Brochure", ageBand: "All Ages", documentName: "QA DEV Synthetic Select Brochure" },
].map((f) => Object.freeze({ ...f, filePath: `library/${deterministicUuid(`library:${f.key}`)}.pdf`, fileName: `${f.key}.pdf` })));

export const QA_CLIENT = Object.freeze({
  key: "qa-client",
  email: "qa-client@example.invalid",
  row: {
    first_name: "QA DEV", last_name: "Synthetic Applicant", email: "qa-client@example.invalid",
    mobile_number: "+63 000 000 9001", date_of_birth: "1990-01-15", client_type: "Prospect",
    lifecycle_stage: "Lead", lead_stage: "New Lead", lead_status: "New", product_interest: "Select",
    status: "Active", notes: fixtureNote("qa-client"),
  },
});
export const QA_CLIENT_DOCUMENT = Object.freeze({ key: "qa-client-pdf", name: "QA DEV synthetic upload.pdf" });
/** Same object layout as `pdfUploadPath` in lib/documents/uploaded-pdf.ts. */
export const qaClientPdfPath = (clientId) => `${clientId}/${deterministicUuid(QA_CLIENT_DOCUMENT.key)}.pdf`;
