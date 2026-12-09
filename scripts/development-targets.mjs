/**
 * Shared target guard for maintenance scripts, QA helpers and saved Playwright sessions.
 *
 * Every script resolves its Supabase target here before it creates a client, launches a browser
 * or touches the network. Values come only from the process environment, which the operator
 * loads explicitly with Node's `--env-file` (development: `.env.local`; retained production
 * maintenance: `.env.production-maintenance.local`). Nothing here reads a file implicitly, and no
 * error message ever contains a key, password or token.
 *
 * Script policies:
 * - `development`: QA and session tools. Production is refused, even with every confirmation.
 * - `production`: real staff/carrier maintenance. Needs `--environment=production
 *   --project-ref=<production ref> --confirm-production=<production ref>` and APP_ENV=production.
 * - `explicit`: generic maintenance. Needs `--environment=` and `--project-ref=` naming the loaded
 *   target; production additionally needs `--confirm-production=`.
 */
import { join } from "node:path";

import { assertSupabaseTarget, PRODUCTION_PROJECT_REF } from "../lib/runtime-environment.mjs";
import { FIXTURE_MARKER, QA_USERS } from "./seed-development-data.mjs";

export { PRODUCTION_PROJECT_REF };

const PROJECT_REF = /^[a-z0-9]{20}$/;
const TARGET_FLAGS = /** @type {const} */ (["environment", "project-ref", "confirm-production"]);
const LOCAL_APP_ORIGIN = "http://localhost:3010";

export class ScriptTargetError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = "ScriptTargetError";
  }
}

/**
 * @typedef {'development' | 'production' | 'explicit'} ScriptPolicy
 * @typedef {{ environment: 'development' | 'production', projectRef: string, url: string }} ScriptTarget
 * @typedef {{ environment?: string, projectRef?: string, confirmProduction?: string }} TargetFlags
 */

/**
 * Reads the target flags. `--flag value` (space form) and repeated flags are refused so a value
 * can never be silently ignored or overridden.
 * @param {readonly string[]} argv
 * @returns {TargetFlags}
 */
export function parseTargetFlags(argv) {
  /** @type {Record<string, string>} */
  const seen = {};
  for (const arg of argv) {
    for (const name of TARGET_FLAGS) {
      if (arg === `--${name}`) throw new ScriptTargetError(`--${name} needs a value: --${name}=<value>.`);
      if (!arg.startsWith(`--${name}=`)) continue;
      if (name in seen) throw new ScriptTargetError(`--${name} may be given only once.`);
      seen[name] = arg.slice(name.length + 3);
    }
  }
  return {
    environment: seen.environment,
    projectRef: seen["project-ref"],
    confirmProduction: seen["confirm-production"],
  };
}

/**
 * @param {Record<string, string | undefined>} env
 * @param {'development-script' | 'production-maintenance'} operation
 * @returns {ScriptTarget}
 */
function verifiedTarget(env, operation) {
  let projectRef;
  try {
    projectRef = assertSupabaseTarget({
      appEnv: env.APP_ENV,
      projectRef: env.SUPABASE_PROJECT_REF,
      url: env.NEXT_PUBLIC_SUPABASE_URL,
      vercelEnv: env.VERCEL_ENV || undefined,
      operation,
    });
  } catch (error) {
    throw new ScriptTargetError(error instanceof Error ? error.message : "Supabase target rejected.");
  }
  return {
    environment: operation === "production-maintenance" ? "production" : "development",
    projectRef,
    url: `https://${projectRef}.supabase.co`,
  };
}

/** @param {TargetFlags} flags */
function assertProductionConfirmed(flags) {
  const expected = `--environment=production --project-ref=${PRODUCTION_PROJECT_REF} --confirm-production=${PRODUCTION_PROJECT_REF}`;
  if (
    flags.environment !== "production" ||
    flags.projectRef !== PRODUCTION_PROJECT_REF ||
    flags.confirmProduction !== PRODUCTION_PROJECT_REF
  ) {
    throw new ScriptTargetError(`Production maintenance requires ${expected}.`);
  }
}

/**
 * Resolves and verifies the Supabase target for a script. Pure: no I/O, no network.
 * @param {{ policy: ScriptPolicy, env: Record<string, string | undefined>, argv: readonly string[] }} input
 * @returns {ScriptTarget}
 */
export function resolveScriptTarget({ policy, env, argv }) {
  const flags = parseTargetFlags(argv);

  if (policy === "development") {
    if (env.APP_ENV !== "development" || flags.confirmProduction !== undefined || (flags.environment ?? "development") !== "development") {
      throw new ScriptTargetError("This development tool never targets production; load the development env file.");
    }
    if (flags.projectRef !== undefined && flags.projectRef !== env.SUPABASE_PROJECT_REF) {
      throw new ScriptTargetError("--project-ref does not match SUPABASE_PROJECT_REF.");
    }
    return verifiedTarget(env, "development-script");
  }

  if (policy === "production") {
    assertProductionConfirmed(flags);
    return verifiedTarget(env, "production-maintenance");
  }

  if (policy === "explicit") {
    if (flags.environment !== "development" && flags.environment !== "production") {
      throw new ScriptTargetError("An explicit target is required: --environment=development|production --project-ref=<ref>.");
    }
    if (!flags.projectRef) throw new ScriptTargetError("An explicit target is required: --project-ref=<ref>.");
    if (flags.environment !== env.APP_ENV) throw new ScriptTargetError("--environment does not match APP_ENV.");
    if (flags.projectRef !== env.SUPABASE_PROJECT_REF) {
      throw new ScriptTargetError("--project-ref does not match SUPABASE_PROJECT_REF.");
    }
    if (flags.environment === "production") {
      assertProductionConfirmed(flags);
      return verifiedTarget(env, "production-maintenance");
    }
    if (flags.confirmProduction !== undefined) {
      throw new ScriptTargetError("--confirm-production applies only to --environment=production.");
    }
    return verifiedTarget(env, "development-script");
  }

  throw new ScriptTargetError("Unknown script policy.");
}

/**
 * Required values, named but never echoed when missing.
 * @template {string} K
 * @param {Record<string, string | undefined>} env
 * @param {readonly K[]} names
 * @returns {Record<K, string>}
 */
export function requireScriptEnv(env, names) {
  const missing = names.filter((name) => !env[name]?.trim());
  if (missing.length) {
    throw new ScriptTargetError(`Missing env: ${missing.join(", ")}. Load it explicitly with node --env-file=<file>.`);
  }
  return /** @type {Record<K, string>} */ (Object.fromEntries(names.map((name) => [name, env[name]])));
}

/**
 * Process entry point: verifies the target and required env, or aborts with exit code 1 before
 * the caller can create a client or open a connection.
 * @template {string} K
 * @param {{ policy: ScriptPolicy, required?: readonly K[], env?: Record<string, string | undefined>, argv?: readonly string[] }} input
 * @returns {ScriptTarget & { values: Record<K, string> }}
 */
export function guardScript({ policy, required = [], env = process.env, argv = process.argv.slice(2) }) {
  try {
    const target = resolveScriptTarget({ policy, env, argv });
    return { ...target, values: requireScriptEnv(env, required) };
  } catch (error) {
    console.error(`ABORT: ${error instanceof Error ? error.message : "target check failed"}`);
    process.exit(1);
  }
}

/* ---------- saved Playwright sessions ---------- */

/**
 * Browser tools run only against the local development server at exactly http://localhost:3010
 * (a single trailing slash is tolerated); a deployed origin is never automated.
 * @param {string | undefined} value
 * @returns {string} origin
 */
export function assertLocalBaseUrl(value) {
  if (value !== LOCAL_APP_ORIGIN && value !== `${LOCAL_APP_ORIGIN}/`) {
    throw new ScriptTargetError(`The Playwright base URL must be exactly ${LOCAL_APP_ORIGIN}.`);
  }
  return LOCAL_APP_ORIGIN;
}

/**
 * Saved sessions belong only to a development project, never production.
 * @param {string} projectRef
 */
function assertDevelopmentRef(projectRef) {
  if (typeof projectRef !== "string" || !PROJECT_REF.test(projectRef) || projectRef === PRODUCTION_PROJECT_REF) {
    throw new ScriptTargetError("Saved sessions exist only for a development project.");
  }
}

/**
 * Saved sessions are kept per development project so a session from another project is never loaded.
 * @param {string} projectRef
 * @param {string} appRoot absolute path of the app repository
 */
export function developmentStorageStatePath(projectRef, appRoot) {
  assertDevelopmentRef(projectRef);
  return join(appRoot, ".auth", "development", projectRef, "staff.json");
}

/**
 * Browser test actors are only the accounts scripts/seed-development.mjs owns.
 * @param {string | undefined} email
 * @returns {string} normalized email
 */
export function assertSyntheticActorEmail(email) {
  const normalized = email?.trim().toLowerCase() ?? "";
  if (!QA_USERS.some((u) => u.email === normalized)) {
    throw new ScriptTargetError("Browser test actors must be seeded development fixtures (qa-*@example.invalid).");
  }
  return normalized;
}

/**
 * Refuses a missing, mismatched, Inactive, re-roled or untagged actor: the CRM row and the Auth
 * account must be the same seeded fixture. Never reactivates: inactive stays inactive.
 * @param {{ email: string,
 *   publicRow: { id?: string, email?: string, role?: string, status?: string } | null | undefined,
 *   authUser: { id?: string, email?: string, app_metadata?: Record<string, unknown> } | null | undefined }} input
 * @returns {string} user id
 */
export function assertOwnedAuthActor({ email, publicRow, authUser }) {
  const fixture = QA_USERS.find((u) => u.email === email);
  if (!fixture) throw new ScriptTargetError("Browser test actors must be seeded development fixtures (qa-*@example.invalid).");
  if (!publicRow?.id || publicRow.email?.toLowerCase() !== email) {
    throw new ScriptTargetError("The test actor has no matching public.users row; run scripts/seed-development.mjs first.");
  }
  if (publicRow.status !== "Active") {
    throw new ScriptTargetError("The test actor is not Active; this tool never reactivates accounts.");
  }
  if (publicRow.role !== fixture.role) {
    throw new ScriptTargetError("The test actor's role does not match its seeded fixture.");
  }
  if (!authUser?.id || authUser.id !== publicRow.id || authUser.email?.toLowerCase() !== email) {
    throw new ScriptTargetError("The test actor's Auth account does not match its public.users row.");
  }
  const meta = authUser.app_metadata ?? {};
  if (meta.dev_fixture !== FIXTURE_MARKER || meta.fixture_key !== fixture.key) {
    throw new ScriptTargetError(`The test actor's Auth account is not a ${FIXTURE_MARKER} fixture.`);
  }
  return authUser.id;
}

/**
 * Reads the actor's CRM row and Auth account through an already target-guarded service client
 * and verifies it with assertOwnedAuthActor. Read-only.
 * @param {import("@supabase/supabase-js").SupabaseClient} db
 * @param {string} email normalized fixture email
 * @returns {Promise<string>} user id
 */
export async function verifyFixtureActor(db, email) {
  const { data: publicRow, error } = await db
    .from("users")
    .select("id, email, role, status")
    .eq("email", email)
    .maybeSingle();
  if (error) throw new ScriptTargetError("The test actor's public.users row could not be read.");
  let authUser = null;
  if (publicRow?.id) {
    const { data, error: authError } = await db.auth.admin.getUserById(publicRow.id);
    if (authError) throw new ScriptTargetError("The test actor's Auth account could not be read.");
    authUser = data?.user ?? null;
  }
  return assertOwnedAuthActor({ email, publicRow, authUser });
}

/** @param {string} value */
function decodeBase64Url(value) {
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

/**
 * @param {string} raw cookie value as written by @supabase/ssr
 * @returns {{ access_token?: unknown, user?: { id?: unknown } }}
 */
function decodeSessionCookie(raw) {
  const text = raw.startsWith("base64-") ? decodeBase64Url(raw.slice("base64-".length)) : decodeURIComponent(raw);
  const session = JSON.parse(text);
  if (!session || typeof session !== "object") throw new Error("not a session");
  return session;
}

/** @param {string} jwt */
function jwtClaims(jwt) {
  const parts = jwt.split(".");
  if (parts.length !== 3) throw new Error("not a JWT");
  return JSON.parse(decodeBase64Url(parts[1]));
}

/**
 * Verifies a Playwright storage state before it is saved or loaded: every Supabase auth key is for
 * `projectRef` and lives on the local dev server, nothing is stored for a hosted Supabase domain,
 * and the session's Auth issuer (and, when given, its user) is the expected development actor.
 * Unrelated third-party cookies are ignored. Token contents never reach an error.
 * @param {{ cookies?: Array<{ name: string, value: string, domain: string }>, origins?: Array<{ origin: string, localStorage?: Array<{ name: string }> }> }} state
 * @param {{ projectRef: string, baseUrl: string, expectedUserId?: string }} expected
 * @returns {{ userId: string }}
 */
export function verifySessionState(state, { projectRef, baseUrl, expectedUserId }) {
  assertDevelopmentRef(projectRef);
  const origin = assertLocalBaseUrl(baseUrl);
  const host = new URL(origin).hostname;
  const cookies = state?.cookies ?? [];
  const storageKey = `sb-${projectRef}-auth-token`;

  for (const entry of state?.origins ?? []) {
    for (const item of entry.localStorage ?? []) {
      if (item.name.startsWith("sb-") && (entry.origin !== origin || !item.name.startsWith(`sb-${projectRef}-`))) {
        throw new ScriptTargetError("The saved session contains Supabase state outside the development project.");
      }
    }
  }
  for (const cookie of cookies) {
    const domain = cookie.domain.replace(/^\./, "");
    if (/(^|\.)supabase\.(co|in)$/.test(domain)) {
      throw new ScriptTargetError("The saved session contains a cookie for a hosted Supabase domain.");
    }
    if (cookie.name.startsWith("sb-") && (domain !== host || !cookie.name.startsWith(`sb-${projectRef}-`))) {
      throw new ScriptTargetError("The saved session contains an auth cookie outside the local development project.");
    }
  }

  const byName = new Map(cookies.map((c) => [c.name, c.value]));
  let raw = byName.get(storageKey);
  if (!raw) {
    const chunks = [];
    for (let i = 0; byName.has(`${storageKey}.${i}`); i++) chunks.push(byName.get(`${storageKey}.${i}`));
    raw = chunks.join("");
  }
  if (!raw) throw new ScriptTargetError("The saved session has no auth cookie for the development project.");

  let claims;
  let sessionUserId;
  try {
    const session = decodeSessionCookie(raw);
    if (typeof session.access_token !== "string") throw new Error("no access token");
    claims = jwtClaims(session.access_token);
    sessionUserId = session.user?.id;
  } catch {
    throw new ScriptTargetError("The saved session's auth cookie could not be decoded.");
  }
  if (claims?.iss !== `https://${projectRef}.supabase.co/auth/v1`) {
    throw new ScriptTargetError("The saved session was issued by a different Supabase project.");
  }
  if (typeof claims.sub !== "string" || !claims.sub || (sessionUserId !== undefined && sessionUserId !== claims.sub)) {
    throw new ScriptTargetError("The saved session has no consistent user.");
  }
  if (expectedUserId !== undefined && claims.sub !== expectedUserId) {
    throw new ScriptTargetError("The saved session belongs to a different user than the test actor.");
  }
  return { userId: claims.sub };
}
