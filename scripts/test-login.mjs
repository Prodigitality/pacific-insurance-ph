/**
 * Playwright smoke test for the staff login flow, against the local development server only.
 *
 *   TEST_EMAIL=qa-staff@example.invalid TEST_PASSWORD='<fixture password>' \
 *     node --env-file=.env.local scripts/test-login.mjs
 *
 * BASE_URL defaults to PLAYWRIGHT_BASE_URL, then http://localhost:3010, and must be exactly
 * http://localhost:3010. There are no default credentials: TEST_EMAIL must be a seeded development
 * fixture (scripts/seed-development.mjs), verified Active and fixture-tagged through the
 * development service client before the browser starts. Drives a real headless Chromium: confirms
 * the auth redirect, signs in, verifies the session was issued by the development project for that
 * actor, and checks the dashboard + Clients screen render.
 */
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import WebSocket from "ws";

import {
  assertLocalBaseUrl,
  assertSyntheticActorEmail,
  guardScript,
  verifyFixtureActor,
  verifySessionState,
} from "./development-targets.mjs";

// supabase-js needs a WebSocket constructor at init; Node < 22 has none.
if (typeof globalThis.WebSocket === "undefined") globalThis.WebSocket = WebSocket;

const target = guardScript({
  policy: "development",
  required: ["SUPABASE_SERVICE_ROLE_KEY", "TEST_EMAIL", "TEST_PASSWORD"],
});
let BASE;
let EMAIL;
let USER_ID;
try {
  BASE = assertLocalBaseUrl(process.env.BASE_URL ?? process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3010");
  EMAIL = assertSyntheticActorEmail(target.values.TEST_EMAIL);
  const db = createClient(target.url, target.values.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  USER_ID = await verifyFixtureActor(db, EMAIL);
} catch (e) {
  console.error(`ABORT: ${e.message}`);
  process.exit(1);
}
const PASSWORD = target.values.TEST_PASSWORD;

const results = [];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

try {
  // 1. Unauthenticated root should redirect to /login (proxy guard).
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/login/, { timeout: 20000 });
  results.push(`PASS  unauthenticated / → ${new URL(page.url()).pathname}`);

  // 2. Sign in.
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await Promise.all([
    page.waitForURL(/\/dashboard/, { timeout: 25000 }),
    page.click('form:has(input[name="password"]) button[type="submit"]'),
  ]);
  results.push(`PASS  signed in → ${new URL(page.url()).pathname}`);

  // 3. The session belongs to the development project, on the local server.
  verifySessionState(await page.context().storageState(), {
    projectRef: target.projectRef,
    baseUrl: BASE,
    expectedUserId: USER_ID,
  });
  results.push("PASS  session issued by the development project");

  // 4. Dashboard shell rendered.
  await page.waitForSelector("text=Clients", { timeout: 15000 });
  const h1 = (await page.textContent("h1").catch(() => null))?.trim() ?? "n/a";
  results.push(`PASS  dashboard rendered (h1: "${h1}")`);

  // 5. Real Clients screen.
  await page.goto(`${BASE}/clients`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("text=Add client", { timeout: 15000 });
  results.push("PASS  /clients shows the wired Clients screen");

  await page.screenshot({ path: "scripts/login-test.png", fullPage: true });
  results.push("PASS  screenshot → scripts/login-test.png");
} catch (e) {
  results.push(`FAIL  ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`);
  await page.screenshot({ path: "scripts/login-test-fail.png", fullPage: true }).catch(() => {});
  console.log(results.join("\n"));
  await browser.close();
  process.exit(1);
}

console.log(results.join("\n"));
await browser.close();
