/**
 * Bootstrap only: create the real staff auth users (Matt, Eman) and their public.users rows on
 * the empty production project. Matt signs in as the agency mailbox `admin@` (Phase J, DJ8);
 * invite everyone else from Settings → Team. Production only: development uses the synthetic
 * fixtures from scripts/seed-development.mjs and never receives real staff identities.
 *
 * Run from the project root with the retained production credentials loaded explicitly:
 *
 *   SEED_PASSWORD='your-strong-password' \
 *     node --env-file=.env.production-maintenance.local scripts/seed-staff.mjs \
 *     --environment=production --project-ref=lihekcuksskwipkajjyv \
 *     --confirm-production=lihekcuksskwipkajjyv
 *
 * Idempotent: re-running updates the public.users row and leaves existing auth
 * users in place. Change SEED_PASSWORD or reset passwords from the Supabase
 * dashboard afterwards.
 */
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";

import { guardScript } from "./development-targets.mjs";

// supabase-js needs a WebSocket constructor at init; Node < 22 has none.
if (typeof globalThis.WebSocket === "undefined") globalThis.WebSocket = WebSocket;

const target = guardScript({
  policy: "production",
  required: ["SUPABASE_SERVICE_ROLE_KEY", "SEED_PASSWORD"],
});
const password = target.values.SEED_PASSWORD;

const supabase = createClient(target.url, target.values.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const staff = [
  { email: "admin@pacificinsuranceph.com", fullName: "Matt", role: "Owner" },
  { email: "eman@pacificinsuranceph.com", fullName: "Eman", role: "Admin" },
];

for (const s of staff) {
  let userId;

  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email: s.email,
    password,
    email_confirm: true,
    user_metadata: { full_name: s.fullName },
  });

  if (createErr) {
    if (/already|registered|exists/i.test(createErr.message)) {
      const { data: list } = await supabase.auth.admin.listUsers();
      userId = list.users.find((u) => u.email === s.email)?.id;
    } else {
      console.error(`Failed to create ${s.email}:`, createErr.message);
      process.exit(1);
    }
  } else {
    userId = created.user.id;
  }

  const { error: upsertErr } = await supabase
    .from("users")
    .upsert(
      { id: userId, full_name: s.fullName, email: s.email, role: s.role },
      { onConflict: "id" },
    );

  if (upsertErr) {
    console.error(`Failed to upsert users row for ${s.email}:`, upsertErr.message);
    process.exit(1);
  }

  console.log(`Seeded ${s.email} (${s.role}) -> ${userId}`);
}

console.log("Done.");
