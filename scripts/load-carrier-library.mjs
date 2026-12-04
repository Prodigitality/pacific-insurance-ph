/**
 * Bulk-load Pacific Cross carrier assets into `document_library`.
 *
 * Mirrors what `app/(app)/settings/actions.ts` does through the UI —
 * `library/<uuid>.<ext>` object keys, the 25 MB cap, the PDF/DOC/DOCX/XLSX allowlist,
 * a size re-read from storage after upload, insert as Active + Pending Approval,
 * then `approve_document_library_asset` — so assets loaded here are
 * indistinguishable from ones an admin uploaded by hand.
 *
 * Source files are read IN PLACE from the sibling `docs/` repo. Nothing is ever
 * copied into this repo, and the loader never walks a directory: every file it
 * touches is named in carrier-library-manifest.json. That is deliberate —
 * several files in that tree still carry recoverable client data and must never
 * reach a library staff can attach to client email.
 *
 *   node scripts/load-carrier-library.mjs                       # dry run (default)
 *   node scripts/load-carrier-library.mjs --apply
 *   node scripts/load-carrier-library.mjs --apply --skip-approve
 *   node scripts/load-carrier-library.mjs --apply --archive-tests
 *   node scripts/load-carrier-library.mjs --apply --unapprove --confirm=<loadTag>
 *   node scripts/load-carrier-library.mjs --apply --purge --confirm=<loadTag>
 *   node scripts/load-carrier-library.mjs --apply --purge-orphans
 *
 * Word and Excel sources also get a PDF companion rendered by LibreOffice (`soffice` on
 * PATH, or $SOFFICE_BIN) and stored beside the original, because the browser
 * cannot display .docx faithfully. Pass --no-previews to skip that.
 *
 * A source may list `replacesObjects`: storage keys of an earlier edition it replaces.
 * Rows in the same slot pointing at one of those keys are not a conflict; the new row
 * is inserted and approval demotes the old one to Inactive (kept, never deleted),
 * exactly like uploading a new version in Settings.
 *
 * Other flags: --only=<key-prefix>  --attachments=<dir>  --report=<file>  --force
 *              --no-previews
 */
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

if (typeof globalThis.WebSocket === "undefined") globalThis.WebSocket = WebSocket;

const HERE = dirname(fileURLToPath(import.meta.url));
const BUCKET = "documents";
const MAX_BYTES = 25 * 1024 * 1024;
const SOFFICE = process.env.SOFFICE_BIN ?? "soffice";
/** Word and Excel sources get a PDF companion unless this is passed; PDFs never need one. */
const NO_PREVIEWS = process.argv.includes("--no-previews");
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  XLSX_MIME,
]);
const EXT_FOR_MIME = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  [XLSX_MIME]: "xlsx",
};
/** Rejects the download artifacts and misspellings in the source filenames. */
const DIRTY_NAME = /\((\d)\)|_\d|\[\d+\]|\.(pdf|docx?|xlsx)$|\s{2,}|FlexiShiled/i;
const DOCUMENT_TYPES = new Set([
  "Brochure", "Application Form", "Attestation Letter", "Medical Questionnaire",
  "Renewal Form", "Claim Form", "Email Template Attachment",
  "Authorization Form", "Reference Document", "Enrollment Template",
]);
const AGE_BANDS = new Set(["All Ages", "0-70", "71-100"]);

/* ---------- args ---------- */
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n) => {
  const hit = argv.find((a) => a.startsWith(`--${n}=`));
  return hit ? hit.slice(n.length + 3) : null;
};
const APPLY = flag("apply");
const SKIP_APPROVE = flag("skip-approve");
const ARCHIVE_TESTS = flag("archive-tests");
const UNAPPROVE = flag("unapprove");
const PURGE = flag("purge");
const PURGE_ORPHANS = flag("purge-orphans");
const FORCE = flag("force");
const ONLY = opt("only");
const CONFIRM = opt("confirm");
const REPORT = opt("report");

/* ---------- env ---------- */
function loadEnv() {
  const out = {};
  const path = new URL("../.env.local", import.meta.url);
  try {
    for (const line of readFileSync(path, "utf8").split("\n")) {
      const trimmed = line.trim().replace(/^export\s+/, "");
      if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
      const i = trimmed.indexOf("=");
      out[trimmed.slice(0, i).trim()] = trimmed.slice(i + 1).trim().replace(/^["']|["']$/g, "");
    }
  } catch {
    /* fall through to process.env */
  }
  return (k) => process.env[k] ?? out[k];
}
const env = loadEnv();
const SUPABASE_URL = env("NEXT_PUBLIC_SUPABASE_URL");
const SERVICE_KEY = env("SUPABASE_SERVICE_ROLE_KEY");
// Uploader of record. Has an FK to public.users, so a bad value fails the insert.
const LOADER_USER_ID = env("LOADER_USER_ID") ?? "bd5af85c-e294-4297-b242-eb10e34b77b2";
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (.env.local).");
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/* ---------- manifest ---------- */
const manifest = JSON.parse(readFileSync(join(HERE, "carrier-library-manifest.json"), "utf8"));
const SOURCE_ROOT = resolve(HERE, opt("attachments") ?? manifest.sourceRoot);
const LOAD_TAG = manifest.loadTag;

const md5 = (buf) => createHash("md5").update(buf).digest("hex");
/** An md5 is 32 hex chars, so it formats into a legal UUID — which keeps the
 *  object key indistinguishable from a UI upload while making it re-derivable. */
const md5ToUuid = (h) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
const slotKey = (r) => [r.productVersionId, r.documentType, r.variant ?? "", r.ageBand].join("\0");

function expand() {
  const rows = [];
  for (const source of manifest.sources) {
    if (ONLY && !source.key.startsWith(ONLY)) continue;
    for (const r of source.rows) {
      const pv = manifest.productVersions[r.productVersion];
      if (!pv) fail(`Unknown productVersion "${r.productVersion}" in source ${source.key}`);
      rows.push({
        source,
        productVersionKey: r.productVersion,
        productVersionId: pv.id,
        productLabel: pv.product,
        documentName: r.documentName,
        documentType: r.documentType,
        versionLabel: r.versionLabel,
        variant: r.variant ?? null,
        ageBand: r.ageBand ?? "All Ages",
        effectiveDate: r.effectiveDate ?? null,
        expiryDate: r.expiryDate ?? null,
        distributionNotes: r.distributionNotes ?? null,
        extraNotes: r.extraNotes ?? null,
      });
    }
  }
  return rows;
}

const problems = [];
const fail = (m) => { problems.push(m); };

/* ---------- preflight ---------- */
async function preflight(rows) {
  const sources = [...new Set(rows.map((r) => r.source))];

  for (const s of sources) {
    const full = join(SOURCE_ROOT, s.path);
    if (!existsSync(full)) { fail(`Missing source file: ${s.path}`); continue; }
    const bytes = readFileSync(full);
    const hash = md5(bytes);
    if (hash !== s.md5) fail(`md5 changed for ${s.path} (manifest ${s.md5}, disk ${hash})`);
    if (bytes.length !== s.bytes) fail(`size changed for ${s.path} (manifest ${s.bytes}, disk ${bytes.length})`);
    if (bytes.length > MAX_BYTES) fail(`Over 25 MB: ${s.path}`);
    if (!MIME_TYPES.has(s.mimeType)) fail(`Disallowed MIME ${s.mimeType}: ${s.path}`);
    // A superseded copy quietly replaced with a newer edition must stop the run,
    // not be silently ignored in favour of the stale one we chose.
    for (const sup of s.supersedes ?? []) {
      const supFull = join(SOURCE_ROOT, sup);
      if (!existsSync(supFull)) { fail(`Missing supersedes path: ${sup}`); continue; }
      if (md5(readFileSync(supFull)) !== s.md5) fail(`supersedes copy diverged from ${s.key}: ${sup}`);
    }
    for (const old of s.replacesObjects ?? []) {
      if (!/^library\/[0-9a-f-]+\.(pdf|docx?|xlsx)$/.test(old)) fail(`Bad replacesObjects key "${old}" in ${s.key}`);
    }
  }

  const seenSlot = new Map();
  const seenName = new Map();
  for (const r of rows) {
    if (!DOCUMENT_TYPES.has(r.documentType)) fail(`Bad documentType "${r.documentType}" (${r.documentName})`);
    if (!AGE_BANDS.has(r.ageBand)) fail(`Bad ageBand "${r.ageBand}" (${r.documentName})`);
    if (!r.versionLabel) fail(`Missing versionLabel (${r.documentName})`);
    if (DIRTY_NAME.test(r.documentName)) fail(`Unclean documentName: "${r.documentName}"`);
    // The unique index and the approve routine both key on this tuple, and
    // approve DEMOTES a colliding sibling silently. A duplicate here would
    // publish one row and quietly deactivate the rest.
    const k = slotKey(r);
    if (seenSlot.has(k)) fail(`Duplicate slot: "${r.documentName}" collides with "${seenSlot.get(k)}" (${r.productLabel} / ${r.documentType} / variant ${r.variant ?? "—"} / ${r.ageBand})`);
    else seenSlot.set(k, r.documentName);
    // Names repeat across products on purpose (one document, filed per product
    // because approve refuses a NULL product version), so scope this per product.
    const nameKey = `${r.productVersionId} ${r.documentName}`;
    if (seenName.has(nameKey)) fail(`Duplicate documentName within ${r.productLabel}: "${r.documentName}"`);
    else seenName.set(nameKey, true);
  }

  // wizard-actions.ts hardcodes variant "FlexiShield" and listEligible matches it
  // with ilike (exact). More or fewer than one holder breaks carrier-form matching.
  if (!ONLY) {
    const canonical = rows.filter((r) => r.variant === "FlexiShield");
    if (canonical.length !== 1) fail(`Expected exactly 1 row with variant "FlexiShield", found ${canonical.length}`);
  }

  // A copy-pasted UUID would silently file Select's brochure under Blue Royale.
  const ids = [...new Set(rows.map((r) => r.productVersionId))];
  const { data, error } = await db
    .from("product_versions").select("id, products (name)").in("id", ids);
  if (error) fail(`product_versions lookup failed: ${error.message}`);
  else {
    const byId = new Map((data ?? []).map((v) => [v.id, v.products?.name]));
    for (const r of rows) {
      const actual = byId.get(r.productVersionId);
      if (!actual) fail(`product_version ${r.productVersionId} not found (${r.documentName})`);
      else if (actual !== r.productLabel) fail(`product_version ${r.productVersionId} is "${actual}", manifest says "${r.productLabel}"`);
    }
  }
  return sources;
}

/* ---------- storage + rows ---------- */
async function ensureObject(path, bytes, contentType) {
  const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType, upsert: false });
  if (!error) return "uploaded";
  const msg = String(error.message ?? "");
  const dup = /exist/i.test(msg) || error.statusCode === "409" || error.status === 409;
  if (!dup) throw new Error(`upload ${path}: ${msg}`);
  // Same content-derived path means the same bytes — unless it doesn't, in which
  // case something else owns this key and we must not assume.
  const { data, error: infoError } = await db.storage.from(BUCKET).info(path);
  if (infoError) throw new Error(`info ${path}: ${infoError.message}`);
  if (Number(data?.size) !== bytes.length) {
    throw new Error(`${path} already exists with size ${data?.size}, expected ${bytes.length}`);
  }
  return "reused";
}

/** Sources the browser can't display faithfully, so they get a PDF companion. */
const PREVIEW_MIMES = new Set([
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  XLSX_MIME,
]);

/**
 * Render a Word or Excel source to PDF with LibreOffice.
 *
 * A browser cannot show these files faithfully: docx-preview implements no
 * floating images (`wp:anchor`), no VML shapes and no legacy FORMTEXT fields,
 * and a carrier application form is mostly those — the Blue Royale 71-100 form
 * alone has 20 anchored images, 27 VML pictures and 76 form fields. Spreadsheets
 * have no browser renderer at all. Converting once here means the viewer can show
 * the real document while Download still hands over the .docx or .xlsx staff
 * actually fill in.
 *
 * Runs on the operator's machine, never on the server: Vercel has no
 * LibreOffice, and the library is a curated set that changes rarely.
 */
function convertToPdf(absSourcePath) {
  const dir = mkdtempSync(join(tmpdir(), "carrier-pdf-"));
  try {
    execFileSync(SOFFICE, ["--headless", "--convert-to", "pdf", "--outdir", dir, absSourcePath],
      { stdio: "pipe", timeout: 180_000 });
    const out = join(dir, basename(absSourcePath).replace(/\.[^.]+$/, "") + ".pdf");
    if (!existsSync(out)) throw new Error("LibreOffice produced no PDF");
    return readFileSync(out);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Preview objects are keyed off the SOURCE md5, not the PDF's — LibreOffice
 * output is not byte-stable, so keying on the render would orphan an object on
 * every re-run. An existing key is therefore reused as-is rather than
 * size-checked, which is the one place this differs from `ensureObject`.
 */
async function ensurePreview(path, bytes) {
  const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (!error) return "rendered";
  const msg = String(error.message ?? "");
  if (/exist/i.test(msg) || error.statusCode === "409" || error.status === 409) return "reused";
  throw new Error(`upload ${path}: ${msg}`);
}

const notesFor = (row) => {
  const bits = [`Source: docs/attachments/${row.source.path} (md5 ${row.source.md5.slice(0, 12)}).`];
  if (row.extraNotes) bits.push(row.extraNotes);
  bits.push(`Bulk-loaded by scripts/load-carrier-library.mjs. [load:${LOAD_TAG}]`);
  return bits.join(" ");
};

const audit = (action, recordId, newValue, previousValue = null) =>
  db.from("audit_logs").insert({
    actor_id: LOADER_USER_ID, action, table_name: "document_library",
    record_id: recordId, previous_value: previousValue, new_value: newValue,
  });

/* ---------- modes ---------- */
async function archiveTests() {
  const KNOWN = [
    "library/4af32665-db61-41c3-a9c1-7e197f9b57d6.pdf",
    "library/dbb2f166-20fe-4918-aac8-52cb463e6718.pdf",
    "library/f7b2e0f4-1f9d-4b95-b9db-918923f0f0d7.pdf",
    "library/422dc377-c326-4581-9f74-3a823c720a65.pdf",
    "library/6e9ff62e-62ed-4700-8721-cde4e99a16ca.pdf",
  ];
  const { data, error } = await db
    .from("document_library").select("id, document_name, status, file_path")
    .like("document_name", "TEST — %").in("file_path", KNOWN);
  if (error) throw new Error(error.message);
  console.log(`\nARCHIVE TEST ROWS — matched ${data.length}`);
  for (const r of data) console.log(`  ${r.status.padEnd(8)} ${r.document_name}`);
  if (data.length !== 5 && !FORCE) {
    console.error(`\n  expected exactly 5, found ${data.length}. Re-run with --force to proceed anyway.`);
    return false;
  }
  if (!APPLY) { console.log("  (dry run — nothing written)"); return true; }
  for (const r of data) {
    if (r.status === "Inactive") { console.log(`  skipped  ${r.document_name} (already Inactive)`); continue; }
    const { error: upErr } = await db.from("document_library").update({ status: "Inactive" }).eq("id", r.id);
    if (upErr) throw new Error(`archive ${r.id}: ${upErr.message}`);
    await audit("update", r.id, { status: "Inactive" }, { status: r.status });
    console.log(`  archived ${r.document_name}`);
  }
  return true;
}

async function taggedRows() {
  const { data, error } = await db
    .from("document_library").select("id, document_name, status, approval_status, file_path")
    .ilike("notes", `%[load:${LOAD_TAG}]%`);
  if (error) throw new Error(error.message);
  return data ?? [];
}

async function unapprove() {
  if (CONFIRM !== LOAD_TAG) { console.error(`--unapprove needs --confirm=${LOAD_TAG}`); return false; }
  const rows = await taggedRows();
  console.log(`\nUNAPPROVE — ${rows.length} tagged rows`);
  if (!APPLY) { console.log("  (dry run — nothing written)"); return true; }
  for (const r of rows) {
    if (r.status === "Inactive") continue;
    const { error } = await db.from("document_library").update({ status: "Inactive" }).eq("id", r.id);
    if (error) throw new Error(`unapprove ${r.id}: ${error.message}`);
    await audit("update", r.id, { status: "Inactive" }, { status: r.status });
  }
  console.log("  done — the library reads as empty to every consumer; rows and objects remain.");
  return true;
}

async function purge(expectedRows) {
  if (CONFIRM !== LOAD_TAG) { console.error(`--purge needs --confirm=${LOAD_TAG}`); return false; }
  const rows = await taggedRows();
  console.log(`\nPURGE — ${rows.length} tagged rows (manifest expects ${expectedRows})`);
  if (rows.length !== expectedRows && !FORCE) {
    console.error("  count mismatch; re-run with --force if that is expected."); return false;
  }
  const ids = rows.map((r) => r.id);
  if (ids.length) {
    // The FK is ON DELETE RESTRICT, so this would fail mid-batch anyway. Failing
    // early with names is far more useful than a constraint error.
    const { data: links, error } = await db
      .from("communication_library_documents")
      .select("document_library_id, document_name_snapshot").in("document_library_id", ids);
    if (error) throw new Error(error.message);
    if (links?.length) {
      console.error(`  ABORT — ${links.length} communication link(s) reference these assets:`);
      for (const l of links) console.error(`    ${l.document_name_snapshot}`);
      return false;
    }
  }
  if (!APPLY) { console.log("  (dry run — nothing written)"); return true; }
  for (const r of rows) {
    const { error } = await db.from("document_library").delete().eq("id", r.id);
    if (error) throw new Error(`delete ${r.id}: ${error.message}`);
    await audit("delete", r.id, null, { document_name: r.document_name, file_path: r.file_path });
  }
  // Refcounted: several rows deliberately share one object (the attestation and
  // the declaration each have four). Only remove bytes nothing points at.
  const paths = [...new Set(rows.map((r) => r.file_path).filter(Boolean))];
  const orphans = [];
  for (const p of paths) {
    const { count, error } = await db
      .from("document_library").select("id", { count: "exact", head: true }).eq("file_path", p);
    if (error) throw new Error(error.message);
    if (!count) orphans.push(p);
  }
  if (orphans.length) {
    const { error } = await db.storage.from(BUCKET).remove(orphans);
    if (error) throw new Error(`remove objects: ${error.message}`);
  }
  console.log(`  deleted ${rows.length} rows, removed ${orphans.length} unreferenced object(s).`);
  return true;
}

async function purgeOrphans(rows) {
  const wanted = new Map();
  for (const r of rows) {
    const s = r.source;
    wanted.set(`library/${md5ToUuid(s.md5)}.${EXT_FOR_MIME[s.mimeType]}`, s.key);
  }
  const found = [];
  for (const [path, key] of wanted) {
    const { count, error } = await db
      .from("document_library").select("id", { count: "exact", head: true }).eq("file_path", path);
    if (error) throw new Error(error.message);
    if (!count) {
      const { error: infoErr } = await db.storage.from(BUCKET).info(path);
      if (!infoErr) found.push({ path, key });
    }
  }
  console.log(`\nPURGE ORPHANS — ${found.length} manifest object(s) in storage with no row`);
  for (const f of found) console.log(`  ${f.key}  ${f.path}`);
  if (!found.length || !APPLY) { if (!APPLY) console.log("  (dry run — nothing written)"); return true; }
  const { error } = await db.storage.from(BUCKET).remove(found.map((f) => f.path));
  if (error) throw new Error(error.message);
  console.log(`  removed ${found.length}.`);
  return true;
}

/* ---------- main load ---------- */
async function load(rows, sources) {
  const results = [];
  const uploads = new Map();

  console.log(`\nPLAN — ${sources.length} uploads, ${rows.length} rows${SKIP_APPROVE ? " (approve skipped)" : ""}`);
  const byProduct = new Map();
  for (const r of rows) {
    if (!byProduct.has(r.productLabel)) byProduct.set(r.productLabel, []);
    byProduct.get(r.productLabel).push(r);
  }
  for (const [product, list] of byProduct) {
    console.log(`\n${product}`);
    for (const r of list) {
      const shared = r.source.rows.length > 1 ? "  [shared]" : "";
      console.log(`  ${r.documentType.padEnd(24)} ${(r.variant ?? "—").padEnd(30)} ${r.ageBand.padEnd(9)} ${r.documentName}${shared}`);
    }
  }
  if (!APPLY) { console.log("\n(dry run — nothing written. Re-run with --apply.)"); return results; }

  // Phase 1: every object first, so a failure here never leaves half-published rows.
  const previews = new Map();
  console.log("\nUPLOAD");
  for (const s of sources) {
    const abs = join(SOURCE_ROOT, s.path);
    const bytes = readFileSync(abs);
    const path = `library/${md5ToUuid(s.md5)}.${EXT_FOR_MIME[s.mimeType]}`;
    const state = await ensureObject(path, bytes, s.mimeType);
    uploads.set(s.key, path);
    console.log(`  ${state.padEnd(9)} ${path}  ${s.key}`);

    if (NO_PREVIEWS || !PREVIEW_MIMES.has(s.mimeType)) continue;
    const previewPath = `library/${md5ToUuid(s.md5)}.preview.pdf`;
    try {
      const pdf = convertToPdf(abs);
      if (pdf.length > MAX_BYTES) throw new Error(`rendered PDF is ${pdf.length} bytes, over the 25 MB cap`);
      const pstate = await ensurePreview(previewPath, pdf);
      previews.set(s.key, previewPath);
      console.log(`  ${pstate.padEnd(9)} ${previewPath}  (preview)`);
    } catch (e) {
      // A missing preview degrades to the approximate in-browser render; it must
      // never abort a load that is otherwise fine.
      console.log(`  PREVIEW FAILED for ${s.key}: ${e.message}`);
    }
  }

  console.log("\nINSERT");
  for (const r of rows) {
    const path = uploads.get(r.source.key);
    // The slot tuple the unique index uses. A NULL variant needs `is`, not `eq`.
    let slot = db
      .from("document_library").select("id, file_path, preview_path, approval_status, status")
      .eq("product_version_id", r.productVersionId).eq("document_type", r.documentType)
      .eq("age_band", r.ageBand);
    slot = r.variant === null ? slot.is("variant", null) : slot.eq("variant", r.variant);
    const { data: inSlot, error: slotErr } = await slot;
    if (slotErr) throw new Error(`slot lookup ${r.documentName}: ${slotErr.message}`);
    // Prefer our object for a re-run. Archived history doesn't occupy an approved
    // slot; active editions block it unless explicitly declared as replacements.
    const replaced = new Set(r.source.replacesObjects ?? []);
    const found = (inSlot ?? []).find((x) => x.file_path === path)
      ?? (inSlot ?? []).find((x) => x.status === "Active" && !replaced.has(x.file_path)) ?? null;
    const demotes = (inSlot ?? [])
      .filter((x) => replaced.has(x.file_path) && x.status === "Active" && x.approval_status === "Approved")
      .map((x) => x.id);

    if (found) {
      const same = found.file_path === path;
      const wantPreview = previews.get(r.source.key) ?? null;
      // Backfill only: rows loaded before previews existed carry a null companion.
      // Never overwrite one that is already set — that would orphan its object.
      let backfilled = false;
      if (same && wantPreview && !found.preview_path) {
        const { error: upErr } = await db.from("document_library").update({ preview_path: wantPreview }).eq("id", found.id);
        if (upErr) throw new Error(`preview backfill ${r.documentName}: ${upErr.message}`);
        await audit("update", found.id, { preview_path: wantPreview }, { preview_path: null });
        backfilled = true;
      }
      const state = same ? (backfilled ? "preview" : "skipped") : "conflict";
      results.push({ ...summary(r), id: found.id, state, filePath: found.file_path, demotes });
      console.log(`  ${(same ? (backfilled ? "preview+" : "skipped") : "CONFLICT").padEnd(9)} ${r.documentName}${same ? "" : ` — slot holds ${found.file_path}`}`);
      continue;
    }

    // Trust storage, not the local stat — same as finalizeLibraryUploadAction.
    const { data: info, error: infoErr } = await db.storage.from(BUCKET).info(path);
    if (infoErr) throw new Error(`info ${path}: ${infoErr.message}`);
    const size = Number(info?.size ?? 0);
    if (size > MAX_BYTES) throw new Error(`${path} is ${size} bytes, over the 25 MB cap`);

    const { data: created, error } = await db.from("document_library").insert({
      product_version_id: r.productVersionId,
      document_name: r.documentName,
      document_type: r.documentType,
      version_label: r.versionLabel,
      variant: r.variant,
      age_band: r.ageBand,
      file_path: path,
      preview_path: previews.get(r.source.key) ?? null,
      original_file_name: r.source.originalFileName,
      mime_type: r.source.mimeType,
      file_size_bytes: size,
      effective_date: r.effectiveDate,
      expiry_date: r.expiryDate,
      status: "Active",
      approval_status: "Pending Approval",
      notes: notesFor(r),
      distribution_notes: r.distributionNotes,
      uploaded_by: LOADER_USER_ID,
    }).select("id").single();
    if (error) throw new Error(`insert ${r.documentName}: ${error.message}`);
    await audit("create", created.id, {
      document_name: r.documentName, document_type: r.documentType,
      version_label: r.versionLabel, variant: r.variant, age_band: r.ageBand, file_path: path,
    });
    results.push({ ...summary(r), id: created.id, state: "inserted", filePath: path, demotes });
    console.log(`  inserted  ${r.documentName}${demotes.length ? ` (replaces ${demotes.length} on approval)` : ""}`);
  }

  if (SKIP_APPROVE) {
    console.log("\nAPPROVE skipped — rows are Active + Pending Approval and invisible to every picker.");
    return results;
  }

  console.log("\nAPPROVE");
  for (const r of results) {
    if (r.state === "conflict") continue;
    const { error } = await db.rpc("approve_document_library_asset", { p_asset_id: r.id });
    if (error) throw new Error(`approve ${r.documentName}: ${error.message}`);
    await audit("update", r.id, { status: "Active", approval_status: "Approved" });
    // approve_document_library_asset demoted these slot siblings; record it per row.
    for (const id of r.demotes ?? []) {
      await audit("update", id, { status: "Inactive", replacedBy: r.id }, { status: "Active" });
    }
    r.state = r.state === "skipped" ? "re-approved" : "approved";
    console.log(`  approved  ${r.documentName}${r.demotes?.length ? ` — demoted ${r.demotes.length} earlier edition` : ""}`);
  }
  return results;
}

const summary = (r) => ({
  key: r.source.key, documentName: r.documentName, documentType: r.documentType,
  variant: r.variant, ageBand: r.ageBand, product: r.productLabel,
});

/* ---------- run ---------- */
(async () => {
  console.log(`carrier-library loader — ${APPLY ? "APPLY" : "DRY RUN (no writes)"}`);
  console.log(`manifest  ${manifest.sources.length} sources, ${manifest.sources.reduce((n, s) => n + s.rows.length, 0)} rows, tag ${LOAD_TAG}`);
  console.log(`sources   ${SOURCE_ROOT}`);
  if (ONLY) console.log(`filter    --only=${ONLY}`);

  const rows = expand();
  const sources = [...new Set(rows.map((r) => r.source))];

  if (ARCHIVE_TESTS) { process.exit((await archiveTests()) ? 0 : 1); }
  if (UNAPPROVE) { process.exit((await unapprove()) ? 0 : 1); }
  if (PURGE) { process.exit((await purge(rows.length)) ? 0 : 1); }
  if (PURGE_ORPHANS) { process.exit((await purgeOrphans(rows)) ? 0 : 1); }

  console.log("\nPREFLIGHT");
  await preflight(rows);
  if (problems.length) {
    console.error(`  ${problems.length} problem(s) — nothing written:\n`);
    for (const p of problems) console.error(`  ✗ ${p}`);
    process.exit(1);
  }
  console.log(`  ok  ${sources.length} source files present, md5 and size match the manifest`);
  console.log(`  ok  ${sources.length} within 25 MB and pdf / doc / docx / xlsx`);
  console.log(`  ok  ${rows.length} unique (product version, type, variant, age band) slots`);
  console.log(`  ok  ${rows.length} unique, clean document names`);
  console.log(`  ok  product version ids resolve to the products the manifest names`);
  if (!ONLY) console.log(`  ok  exactly one row carries the canonical "FlexiShield" variant`);

  const results = await load(rows, sources);

  if (REPORT && APPLY) {
    writeFileSync(REPORT, JSON.stringify({ loadTag: LOAD_TAG, at: new Date().toISOString(), results }, null, 2));
    console.log(`\nreport written to ${REPORT}`);
  }
  if (APPLY) {
    const tally = results.reduce((acc, r) => ({ ...acc, [r.state]: (acc[r.state] ?? 0) + 1 }), {});
    console.log(`\nDONE — ${Object.entries(tally).map(([k, v]) => `${v} ${k}`).join(", ")}`);
    if (tally.conflict) process.exit(2);
  }
})().catch((e) => { console.error(`\nFAILED: ${e.message}`); process.exit(2); });
