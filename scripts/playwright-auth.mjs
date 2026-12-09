/**
 * Generate a saved Playwright auth session so the Playwright MCP browser starts
 * already signed in as a synthetic development staff account.
 *
 * Development only: refuses production, even with confirmation flags. The actor must already
 * exist as an Active `@example.invalid` fixture (scripts/seed-development.mjs creates them);
 * this script never creates, re-passwords, re-roles or reactivates an account.
 *
 * Prerequisite: the dev server is running at exactly http://localhost:3010 (PLAYWRIGHT_BASE_URL,
 * if set, must equal it) against the same development project.
 *
 *   npm run auth:playwright
 *   # equivalent: node --env-file=.env.local scripts/playwright-auth.mjs
 *
 * Writes .auth/development/<SUPABASE_PROJECT_REF>/staff.json (gitignored — holds a live session
 * token) only after the session's cookies and Auth issuer are verified for that project. The
 * Playwright MCP loads it via: --isolated --storage-state <abs>/.auth/development/<ref>/staff.json
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import WebSocket from "ws";

import {
  assertLocalBaseUrl,
  assertSyntheticActorEmail,
  developmentStorageStatePath,
  guardScript,
  verifyFixtureActor,
  verifySessionState,
} from "./development-targets.mjs";

// supabase-js needs a WebSocket constructor at init; Node < 22 has none.
if (typeof globalThis.WebSocket === "undefined") globalThis.WebSocket = WebSocket;

const target = guardScript({
  policy: "development",
  required: ["SUPABASE_SERVICE_ROLE_KEY", "PLAYWRIGHT_TEST_EMAIL", "PLAYWRIGHT_TEST_PASSWORD"],
});
const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function abort(message) {
  console.error(`ABORT: ${message}`);
  process.exit(1);
}

let email;
let baseUrl;
let statePath;
try {
  email = assertSyntheticActorEmail(target.values.PLAYWRIGHT_TEST_EMAIL);
  baseUrl = assertLocalBaseUrl(process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3010");
  statePath = developmentStorageStatePath(target.projectRef, APP_ROOT);
} catch (e) {
  abort(e.message);
}
const password = target.values.PLAYWRIGHT_TEST_PASSWORD;

// 1. Confirm the actor is an Active seeded fixture whose Auth account carries the seed's tag. Read-only.
const supabase = createClient(target.url, target.values.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
let userId;
try {
  userId = await verifyFixtureActor(supabase, email);
} catch (e) {
  abort(e.message);
}
console.log(`✓ actor verified: ${email}`);

// 2. Log in through the real local UI, verify the session's project, then save it.
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
try {
  await page.goto(`${baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await Promise.all([
    page.waitForURL(/\/dashboard/, { timeout: 25000 }),
    page.click('form:has(input[name="password"]) button[type="submit"]'),
  ]);
} catch (e) {
  await browser.close();
  abort(
    `login failed (is the dev server running at ${baseUrl}?): ${e instanceof Error ? e.message.split("\n")[0] : e}`,
  );
}

const state = await page.context().storageState();
await browser.close();
try {
  verifySessionState(state, { projectRef: target.projectRef, baseUrl, expectedUserId: userId });
} catch (e) {
  abort(`${e.message} Nothing was saved; check the dev server's environment.`);
}
mkdirSync(dirname(statePath), { recursive: true, mode: 0o700 });
writeFileSync(statePath, JSON.stringify(state, null, 2), { mode: 0o600 });
console.log(`✓ saved auth state → ${statePath}`);
console.log("Done. Restart Claude Code so the Playwright MCP reloads the saved session.");
