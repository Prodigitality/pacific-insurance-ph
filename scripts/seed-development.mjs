/**
 * Seeds the DEVELOPMENT Supabase project with synthetic data only. Production is refused before
 * any client or request exists (scripts/development-targets.mjs → lib/runtime-environment.mjs).
 *
 *   node --env-file=.env.local scripts/seed-development.mjs
 *
 * Requires APP_ENV=development, SUPABASE_PROJECT_REF, NEXT_PUBLIC_SUPABASE_URL,
 * SUPABASE_SERVICE_ROLE_KEY and four separate untracked passwords (DEV_SEED_OWNER_PASSWORD,
 * DEV_SEED_ADMIN_PASSWORD, DEV_SEED_STAFF_PASSWORD, DEV_SEED_AGENT_PASSWORD). The controlled test
 * mailbox is NEXT_PUBLIC_GMAIL_SENDER_EMAIL plus an equal GMAIL_SENDER_EMAIL, or neither: without it
 * the mailbox policy is left unchanged and Gmail cutover stays pending. DEV_GMAIL_ALLOWED_RECIPIENTS
 * lists addresses the final check accepts besides reserved domains.
 *
 * Idempotent, and never touches a record it cannot identify:
 * 1. Preflight (reads only): every person-bearing row must be a known migration seed or visibly
 *    synthetic, Gmail history must belong to the configured test mailbox, and every QA actor,
 *    fixture row and storage key must be absent or owned by this seed. Otherwise it aborts.
 * 2. Mailbox policy (0080): repoints to the configured test mailbox, and disables push.
 * 3. Rewrites the historical seeds in place, every person-bearing column, ids and links kept;
 *    clears live carrier portal URLs.
 * 4. Ensures the tagged QA actors (Owner, Admin, Staff, Agent), one labelled QA client with the
 *    sample PDF, and synthetic carrier-library originals by development catalog id.
 * 5. Verifies no unknown or historical person row, account number or portal URL remains; prints counts only.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";

import { guardScript } from "./development-targets.mjs";
import {
  FIXTURE_MARKER, HISTORICAL_ACCOUNT_NUMBERS, HISTORICAL_CLIENT_EMAILS, HISTORICAL_CONTACT_EMAILS,
  HISTORICAL_GROUP_MEMBERS, HISTORICAL_GROUP_NAMES, HISTORICAL_OR_TAGS, HISTORICAL_PAYMENT_CHANNEL_LABELS,
  HISTORICAL_POLICY_TAGS, LIBRARY_FIXTURES, LIBRARY_PRODUCT, PERSON_FIELDS, QA_CLIENT, QA_CLIENT_DOCUMENT, QA_PASSWORD_ENVS,
  QA_USERS, classifyPersonRow, fixtureNote, fixturePasswords, isOwnedFixture, parseRecipientAllowlist,
  patchApplied, planAuthFixture, planMailboxPolicy, qaClientPdfPath, resolveDevelopmentMailbox, syntheticClientPatch,
  syntheticContactPatch, syntheticGroupMemberPatch, syntheticGroupPatch, syntheticOrNumber, syntheticPaymentChannelPatch,
  syntheticPdf, syntheticPolicyNumber,
} from "./seed-development-data.mjs";

// Target and required values first: nothing below may run against an unverified project.
const target = guardScript({ policy: "development", required: ["SUPABASE_SERVICE_ROLE_KEY", ...QA_PASSWORD_ENVS] });

const BUCKET = "documents";
const PAGE = 1000;
const GMAIL_HISTORY_TABLES = ["gmail_connections", "gmail_inbox_sync", "gmail_inbox_notifications", "gmail_inbox_messages", "gmail_outbound_messages"];

/** @param {string} message */
function abort(message) {
  console.error(`ABORT: ${message}`);
  process.exit(1);
}

let passwords;
let mailbox;
try {
  passwords = fixturePasswords(process.env);
  mailbox = resolveDevelopmentMailbox(process.env);
} catch (error) {
  abort(error instanceof Error ? error.message : "invalid seed configuration");
}
const allowlist = parseRecipientAllowlist(process.env.DEV_GMAIL_ALLOWED_RECIPIENTS);
const samplePdf = readFileSync(new URL("../qa-oct2/fixtures/sample.pdf", import.meta.url));

if (typeof globalThis.WebSocket === "undefined") globalThis.WebSocket = WebSocket;
const db = createClient(target.url, target.values.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** Unwraps a supabase-js result; messages are Postgres/Storage text, never credentials. */
async function must(label, promise) {
  const { data, error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
}

/** @param {string} table @param {string} columns */
async function fetchAll(table, columns) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const page = await must(table, db.from(table).select(columns).order("id").range(from, from + PAGE - 1));
    rows.push(...page);
    if (page.length < PAGE) return rows;
  }
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/* ---------- person-row audit ---------- */

/** Counts each person table's rows by classification. Group members are judged with their group's name. */
async function auditPersonRows() {
  const groups = await fetchAll("group_accounts", `id, ${PERSON_FIELDS.group_accounts.join(", ")}`);
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const counts = {};
  for (const table of Object.keys(PERSON_FIELDS)) {
    const rows = table === "group_accounts" ? groups
      : await fetchAll(table, `id, ${PERSON_FIELDS[table].join(", ")}${table === "group_members" ? ", group_id" : ""}`);
    const tally = { historical: 0, synthetic: 0, unknown: 0 };
    for (const row of rows) tally[classifyPersonRow(table, row, { groupName: groupName.get(row.group_id), allowlist })] += 1;
    counts[table] = tally;
  }
  return counts;
}

const describeCounts = (counts, kind) =>
  Object.entries(counts).filter(([, t]) => t[kind]).map(([table, t]) => `${t[kind]} ${table}`).join(", ");

/* ---------- preflight (reads only) ---------- */

async function preflight() {
  const audit = await auditPersonRows();
  const unknown = describeCounts(audit, "unknown");
  if (unknown) throw new Error(`Unidentified person records (possibly real data): ${unknown}. Remove them explicitly; this seed will not.`);

  const policy = await must("mailbox policy (is 0080 applied?)",
    db.from("gmail_mailbox_policy").select("mailbox_email, push_subscription"));
  if (policy?.length !== 1) throw new Error("gmail_mailbox_policy must hold exactly one row.");
  let gmailHistory = 0;
  for (const table of GMAIL_HISTORY_TABLES) {
    const { count, error } = await db.from(table).select("*", { count: "exact", head: true });
    if (error) throw new Error(`${table}: ${error.message}`);
    gmailHistory += count ?? 0;
  }
  const mailboxPlan = planMailboxPolicy({ policy: policy[0], mailbox, gmailHistory });

  const bucket = await must("documents bucket", db.storage.getBucket(BUCKET));
  if (bucket.public !== false) throw new Error("The documents bucket must be private.");

  const versions = await must("catalog", db.from("product_versions")
    .select("id, status, products!inner (name)")
    .eq("source_key", LIBRARY_PRODUCT.versionSourceKey).eq("products.name", LIBRARY_PRODUCT.name));
  if (versions.length !== 1 || versions[0].status !== "Active") {
    throw new Error(`Expected one Active ${LIBRARY_PRODUCT.name} version (${LIBRARY_PRODUCT.versionSourceKey}).`);
  }
  const productVersionId = versions[0].id;

  // Auth accounts: page through every user so an untagged account is never missed.
  const authByEmail = new Map();
  for (let page = 1; ; page += 1) {
    const { users } = await must("auth users", db.auth.admin.listUsers({ page, perPage: PAGE }));
    for (const u of users) if (u.email) authByEmail.set(u.email.toLowerCase(), u);
    if (users.length < PAGE) break;
  }
  const publicRows = await must("crm users", db.from("users").select("id, email").in("email", QA_USERS.map((u) => u.email)));
  const actorPlans = QA_USERS.map((fixture) => ({
    fixture,
    plan: planAuthFixture({
      fixture,
      authUser: authByEmail.get(fixture.email) ?? null,
      publicRow: publicRows.find((r) => r.email === fixture.email) ?? null,
    }),
  }));

  const clients = await must("qa client", db.from("clients").select("id, notes").eq("email", QA_CLIENT.email));
  if (clients.length > 1 || (clients[0] && !isOwnedFixture(clients[0].notes, QA_CLIENT.key))) {
    throw new Error(`${QA_CLIENT.email} exists and is not a ${FIXTURE_MARKER} fixture.`);
  }

  for (const f of LIBRARY_FIXTURES) {
    const slot = await must(`library slot ${f.key}`, db.from("document_library").select("id, file_path")
      .eq("product_version_id", productVersionId).eq("document_type", f.documentType).eq("age_band", f.ageBand)
      .is("variant", null).eq("status", "Active").eq("approval_status", "Approved"));
    // Approval demotes an occupied slot; never displace an asset this seed does not own.
    if (slot.some((r) => r.file_path !== f.filePath)) {
      throw new Error(`Library slot ${f.documentType} / ${f.ageBand} already holds another approved asset.`);
    }
    const byPath = await must(`library row ${f.key}`, db.from("document_library").select("id, notes").eq("file_path", f.filePath));
    if (byPath.some((r) => !isOwnedFixture(r.notes, f.key))) throw new Error(`${f.filePath} is used by a row this seed does not own.`);
  }
  return { productVersionId, actorPlans, existingClient: clients[0] ?? null, mailboxPlan, audit };
}

/* ---------- writes ---------- */

async function applyMailboxPolicy({ update, pending }) {
  if (update) await must("mailbox policy", db.from("gmail_mailbox_policy").update(update).eq("id", "agency"));
  console.log(pending
    ? "  mailbox policy  PENDING: no controlled test mailbox configured; policy mailbox unchanged, push disabled, Gmail cutover blocked"
    : "  mailbox policy  controlled test mailbox, push disabled");
}

/** Writes every person field and reads it back; a partial write aborts the run. */
async function rewrite(table, id, patch) {
  const row = await must(`rewrite ${table}`, db.from(table).update(patch).eq("id", id).select(Object.keys(patch).join(", ")).single());
  if (!patchApplied(patch, row)) throw new Error(`${table} ${id} did not keep its synthetic values.`);
}

async function rewriteHistoricalSeeds() {
  const clients = await must("seed clients", db.from("clients").select("id, email").in("email", HISTORICAL_CLIENT_EMAILS));
  for (const c of clients) await rewrite("clients", c.id, syntheticClientPatch(c.email));

  const contacts = await must("seed contacts", db.from("external_contacts").select("id, email").in("email", HISTORICAL_CONTACT_EMAILS));
  for (const c of contacts) await rewrite("external_contacts", c.id, syntheticContactPatch(c.email));

  // Members before groups: members are matched through the group's historical name.
  const groups = await must("seed groups", db.from("group_accounts").select("id, name").in("name", HISTORICAL_GROUP_NAMES));
  let members = 0;
  for (const g of groups) {
    const names = HISTORICAL_GROUP_MEMBERS.filter((m) => m.group === g.name).map((m) => m.name);
    const rows = await must("seed members", db.from("group_members").select("id, full_name").eq("group_id", g.id).in("full_name", names));
    for (const m of rows) {
      await rewrite("group_members", m.id, syntheticGroupMemberPatch(g.name, m.full_name));
      members += 1;
    }
  }
  for (const g of groups) await rewrite("group_accounts", g.id, syntheticGroupPatch(g.name));

  const channels = await must("seed channels", db.from("payment_channels").select("id, label").in("label", HISTORICAL_PAYMENT_CHANNEL_LABELS));
  for (const c of channels) await rewrite("payment_channels", c.id, syntheticPaymentChannelPatch(c.label));

  const policies = await must("seed policies", db.from("policies").select("id, notes").in("notes", HISTORICAL_POLICY_TAGS));
  for (const p of policies) await must("rewrite policy", db.from("policies").update({ policy_number: syntheticPolicyNumber(p.notes) }).eq("id", p.id));
  for (const [payTag, comTag] of Object.entries(HISTORICAL_OR_TAGS)) {
    const or = syntheticOrNumber(payTag);
    await must("rewrite payment OR", db.from("payments").update({ or_number: or }).eq("notes", payTag).not("or_number", "is", null));
    await must("rewrite commission OR", db.from("commissions").update({ or_number: or }).eq("notes", comTag).not("or_number", "is", null));
  }

  await must("portal urls", db.from("integration_settings").update({ portal_url: null }).not("portal_url", "is", null));
  console.log(`  historical seeds  ${clients.length} clients, ${contacts.length} contacts, ${groups.length} groups, ${members} members, ${channels.length} channels, ${policies.length} policies rewritten; portal URLs cleared`);
}

async function ensureActors(actorPlans) {
  const ids = {};
  for (const { fixture, plan } of actorPlans) {
    let id;
    if (plan.action === "create") {
      const created = await must(`create ${fixture.email}`, db.auth.admin.createUser({
        email: fixture.email, password: passwords[fixture.key], email_confirm: true,
        app_metadata: { dev_fixture: FIXTURE_MARKER, fixture_key: fixture.key }, user_metadata: { full_name: fixture.fullName },
      }));
      id = created.user.id;
    } else {
      id = plan.id;
      await must(`update ${fixture.email}`, db.auth.admin.updateUserById(id, { password: passwords[fixture.key], email_confirm: true }));
    }
    await must(`crm row ${fixture.email}`, db.from("users").upsert(
      { id, full_name: fixture.fullName, email: fixture.email, role: fixture.role, status: "Active" }, { onConflict: "id" }));
    ids[fixture.key] = id;
    console.log(`  actor  ${fixture.email} (${fixture.role}) ${plan.action === "create" ? "created" : "refreshed"}`);
  }
  return ids;
}

/** An existing object at a fixture key is reused only when its bytes are exactly this seed's bytes. */
async function ensureObject(path, bytes) {
  const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (error && !/exist|duplicate/i.test(String(error.message)) && error.statusCode !== "409" && error.status !== 409) {
    throw new Error(`upload ${path}: ${error.message}`);
  }
  const stored = Buffer.from(await (await must(`download ${path}`, db.storage.from(BUCKET).download(path))).arrayBuffer());
  if (sha256(stored) !== sha256(bytes)) throw new Error(`${path} holds different content; refusing to reuse it.`);
  return stored.length;
}

async function ensureQaClient(existing, actors) {
  let clientId = existing?.id;
  if (!clientId) {
    const created = await must("qa client", db.from("clients")
      .insert({ ...QA_CLIENT.row, assigned_user_id: actors.staff }).select("id").single());
    clientId = created.id;
  }
  const path = qaClientPdfPath(clientId);
  const docs = await must("qa document", db.from("documents").select("id, notes").eq("file_path", path));
  if (docs.some((d) => !isOwnedFixture(d.notes, QA_CLIENT_DOCUMENT.key))) throw new Error(`${path} is used by a row this seed does not own.`);
  await ensureObject(path, samplePdf);
  if (!docs.length) {
    await must("qa document", db.from("documents").insert({
      client_id: clientId, name: QA_CLIENT_DOCUMENT.name, file_path: path, visibility: "Internal Only",
      uploaded_by: actors.staff, notes: fixtureNote(QA_CLIENT_DOCUMENT.key),
    }));
  }
  console.log(`  qa client  ${QA_CLIENT.email} ${existing ? "reused" : "created"} (assigned to qa-staff), sample PDF filed`);
}

async function ensureLibrary(productVersionId, actors) {
  for (const f of LIBRARY_FIXTURES) {
    const size = await ensureObject(f.filePath, syntheticPdf(f.documentName));
    let row = (await must(`library ${f.key}`, db.from("document_library").select("id, status, approval_status").eq("file_path", f.filePath)))[0];
    if (!row) {
      row = await must(`library ${f.key}`, db.from("document_library").insert({
        product_version_id: productVersionId, document_name: f.documentName, document_type: f.documentType,
        version_label: "DEV-SYNTHETIC-1", variant: null, age_band: f.ageBand, file_path: f.filePath,
        original_file_name: f.fileName, mime_type: "application/pdf", file_size_bytes: size,
        status: "Active", approval_status: "Pending Approval", notes: fixtureNote(f.key), uploaded_by: actors.owner,
      }).select("id, status, approval_status").single());
    }
    if (row.status !== "Active" || row.approval_status !== "Approved") {
      await must(`approve ${f.key}`, db.rpc("approve_document_library_asset", { p_asset_id: row.id }));
    }
  }
  console.log(`  carrier library  ${LIBRARY_FIXTURES.length} synthetic ${LIBRARY_PRODUCT.name} originals approved`);
}

/* ---------- verification (counts only) ---------- */

async function verify() {
  const problems = [];
  const audit = await auditPersonRows();
  for (const kind of ["unknown", "historical"]) {
    const found = describeCounts(audit, kind);
    if (found) problems.push(`${kind} person rows remain: ${found}`);
  }
  const channels = await must("channels", db.from("payment_channels").select("id").in("account_number", HISTORICAL_ACCOUNT_NUMBERS));
  if (channels.length) problems.push(`${channels.length} historical payment account number(s) remain`);
  const portals = await must("portals", db.from("integration_settings").select("id").not("portal_url", "is", null));
  if (portals.length) problems.push(`${portals.length} integration portal URL(s) remain`);
  return problems;
}

/* ---------- run ---------- */

try {
  console.log(`seed-development → ${target.projectRef}`);
  console.log("PREFLIGHT");
  const { productVersionId, actorPlans, existingClient, mailboxPlan, audit } = await preflight();
  console.log(`  ok  no unidentified person rows (${describeCounts(audit, "historical") || "no"} historical seeds to rewrite)`);
  console.log("  ok  Gmail history, private bucket, catalog, actor and fixture collisions");
  console.log("APPLY");
  await applyMailboxPolicy(mailboxPlan);
  await rewriteHistoricalSeeds();
  const actors = await ensureActors(actorPlans);
  await ensureQaClient(existingClient, actors);
  await ensureLibrary(productVersionId, actors);
  console.log("VERIFY");
  const problems = await verify();
  if (problems.length) {
    for (const p of problems) console.error(`  ✗ ${p}`);
    process.exit(1);
  }
  console.log("  ok  no historical or unidentified person rows, account numbers or portal URLs");
  if (mailboxPlan.pending) console.log("  pending  controlled test mailbox; Gmail remains unconfigured");
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : "seed failed"}`);
  process.exit(2);
}
