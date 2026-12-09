/**
 * Create (or update) a single staff user via the Supabase admin API, and the
 * matching public.users row. Email/password provider; email auto-confirmed.
 *
 * The target is always explicit and must match the loaded env file:
 *
 *   USER_EMAIL=a@example.invalid USER_PASSWORD='secret' USER_NAME='QA' USER_ROLE=Owner \
 *     node --env-file=.env.local scripts/create-user.mjs \
 *     --environment=development --project-ref=<development ref>
 *
 *   # retained production maintenance only:
 *   USER_EMAIL=… USER_PASSWORD=… node --env-file=.env.production-maintenance.local \
 *     scripts/create-user.mjs --environment=production --project-ref=lihekcuksskwipkajjyv \
 *     --confirm-production=lihekcuksskwipkajjyv
 */
import { createClient } from "@supabase/supabase-js";
import WebSocket from "ws";

import { guardScript } from "./development-targets.mjs";

// supabase-js needs a WebSocket constructor at init; Node < 22 has none.
if (typeof globalThis.WebSocket === "undefined") globalThis.WebSocket = WebSocket;

const target = guardScript({
  policy: "explicit",
  required: ["SUPABASE_SERVICE_ROLE_KEY", "USER_EMAIL", "USER_PASSWORD"],
});
const email = target.values.USER_EMAIL;
const password = target.values.USER_PASSWORD;
const fullName = process.env.USER_NAME ?? email;
const role = process.env.USER_ROLE ?? "Owner";

const supabase = createClient(target.url, target.values.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let userId;
const { data: created, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
});

if (error) {
  if (/already|registered|exists/i.test(error.message)) {
    const { data: list } = await supabase.auth.admin.listUsers();
    userId = list.users.find((u) => u.email === email)?.id;
    if (userId) {
      await supabase.auth.admin.updateUserById(userId, { password, email_confirm: true });
    }
  } else {
    console.error("createUser failed:", error.message);
    process.exit(1);
  }
} else {
  userId = created.user.id;
}

if (!userId) {
  console.error("Could not resolve user id.");
  process.exit(1);
}

const { error: upErr } = await supabase
  .from("users")
  .upsert({ id: userId, full_name: fullName, email, role }, { onConflict: "id" });
if (upErr) {
  console.error("users upsert failed:", upErr.message);
  process.exit(1);
}

console.log(`OK: ${email} (${role}) -> ${userId}`);
