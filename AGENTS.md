<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Working in this repo

## Plan before writing code

Always plan before you write or change code:

1. Understand the request, then read the relevant context (see below) and the existing code.
2. Reuse existing patterns and utilities instead of inventing new ones.
3. Lay out the approach — and confirm it — before implementing.

Don't jump straight to edits. A short, grounded plan first prevents rework.

## Find the right source of truth

The two colocated repositories have different documentation roles:

1. The parent workspace [`../docs/`](../docs/INDEX.md) is authoritative for current business
   intent, UI behavior, workflows, and client decisions. Start at `../docs/INDEX.md`.
2. This repository's [`docs/`](docs/README.md) is the implementation companion: current build
   status, implementation mappings, and a dated June 2026 baseline converted from the client's
   earlier Word documents.
3. Code and Supabase migrations are the truth for what is implemented. If implementation differs
   from the canonical spec, record the difference in
   [`docs/development-alignment.md`](docs/development-alignment.md); do not silently rewrite the
   business requirement to match the code.

Read the relevant canonical spec and the alignment register before implementing a feature. The
legacy folders below remain useful background, but are not the latest product specification.

- `docs/foundation/` — vision, scope, terminology, system & module architecture
- `docs/data-model/` — database schema
- `docs/frameworks/` — cross-cutting rules (audit trail, automation, dashboards/KPIs, document storage, reference numbering, search)
- `docs/modules/` — per-module blueprints (Client Hub, Prospect Pipeline, Relationship Events, Travel)
- `docs/workflows/` — the 8 operational workflows

## Stack & data layer

Next.js (App Router) + TypeScript, Tailwind + shadcn/ui, Supabase (Postgres / Auth / Storage).
Data access goes through the repository layer in `lib/repositories/` over **supabase-js with the
service role** — no Prisma. Copy the `Clients` repository (interface + supabase implementation +
factory) as the pattern for new entities.

## Playwright MCP (E2E)

Browser sessions must use the **separate development Supabase project**, never production.
Start the local server on port 3010 after configuring `.env.local` from `.env.example`.
Keep retained production maintenance credentials only in ignored
`.env.production-maintenance.local`, loaded explicitly by an authorized maintenance command.

1. Set `APP_ENV=development`, `SUPABASE_PROJECT_REF` and the matching development URL/key tuple.
2. Provision the labelled QA password fixtures with `scripts/seed-development.mjs`; supply
   independent untracked passwords. Do not reactivate historical production QA accounts.
3. Start `npm run dev -- --port 3010`, then `npm run auth:playwright`.
4. Saved state lives at `.auth/development/<SUPABASE_PROJECT_REF>/staff.json`. Configure browser
   consumers to use that exact development path; production state must never be loaded.

`scripts/test-login.mjs` requires explicit `TEST_EMAIL` / `TEST_PASSWORD`; it has no real-user
defaults. Scripts must be invoked with Node's explicit `--env-file` option. Development-only
tools reject production even when production-maintenance confirmations are supplied.

Public Supabase values and `NEXT_PUBLIC_GMAIL_SENDER_EMAIL` are frozen during compilation.
Build Preview and Production separately; never promote a development-built artifact.
Development Gmail uses a dedicated controlled mailbox with a nonempty recipient allowlist
and manual local sync; Preview must not have private Gmail credentials or production cron secrets.
