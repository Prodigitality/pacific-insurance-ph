/**
 * Replay manifest for bootstrapping an empty development project from source migrations, one
 * `apply_migration` call per file in numeric order, named by basename. Local only: reads
 * supabase/migrations and prints JSON (number, name, sha256). Never connects anywhere.
 *
 *   node scripts/migration-manifest.mjs [--through=0080]
 *
 * Record each hosted version returned by apply_migration beside these checksums; hosted versions are
 * timestamps, so the source number is the replay order, not the ledger key.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Numbers intentionally never used; any other hole means a file is missing. */
export const RESERVED_MIGRATION_GAPS = Object.freeze([41]);
const FILE = /^(\d{4})_([a-z0-9_]+)\.sql$/;

/**
 * @param {ReadonlyArray<{ file: string, contents: string | Buffer }>} entries
 * @param {{ through?: number }} [options]
 * @returns {Array<{ number: number, name: string, file: string, sha256: string }>}
 */
export function buildMigrationManifest(entries, { through } = {}) {
  const rows = entries.map(({ file, contents }) => {
    const match = FILE.exec(file);
    if (!match) throw new Error(`Unexpected migration file name: ${file}`);
    return { number: Number(match[1]), name: file.replace(/\.sql$/, ""), file, sha256: createHash("sha256").update(contents).digest("hex") };
  }).sort((a, b) => a.number - b.number);

  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.number)) throw new Error(`Duplicate migration number ${row.number}.`);
    seen.add(row.number);
  }
  const last = through ?? rows.at(-1)?.number ?? 0;
  if (!seen.has(last)) throw new Error(`Migration ${last} does not exist.`);
  for (let n = 1; n <= last; n += 1) {
    const reserved = RESERVED_MIGRATION_GAPS.includes(n);
    if (reserved && seen.has(n)) throw new Error(`Migration number ${n} is reserved and must stay unused.`);
    if (!reserved && !seen.has(n)) throw new Error(`Migration ${String(n).padStart(4, "0")} is missing.`);
  }
  return rows.filter((row) => row.number <= last);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const throughArg = process.argv.slice(2).find((a) => a.startsWith("--through="));
  const through = throughArg ? Number(throughArg.slice("--through=".length)) : undefined;
  if (through !== undefined && !Number.isInteger(through)) {
    console.error("--through must be a migration number.");
    process.exit(1);
  }
  const entries = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((file) => ({ file, contents: readFileSync(new URL(file, dir)) }));
  try {
    console.log(JSON.stringify(buildMigrationManifest(entries, { through }), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "manifest failed");
    process.exit(1);
  }
}
