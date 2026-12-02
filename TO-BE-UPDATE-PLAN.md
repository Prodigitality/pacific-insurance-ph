# To-Be Update Plan — Current State (condensed 2026-11-25)

This file is the plan's current state: what shipped and when, what is still open, the decisions in force, and the rules for the next phase. The full history (investigations, verification transcripts, superseded designs) is preserved verbatim in [`docs/archive/TO-BE-UPDATE-PLAN-full-2026-11-25.md`](docs/archive/TO-BE-UPDATE-PLAN-full-2026-11-25.md). Read it only when you need the evidence behind an entry below.

- Priorities: [`docs/build-roadmap.md`](docs/build-roadmap.md).
- Implementation evidence and spec drift: [`docs/development-alignment.md`](docs/development-alignment.md).
- Client intent: the notes repo `../docs/` (start at `../docs/INDEX.md`).

**ID namespaces.**
- `A1`–`K10` and `L1`–`L16` are plan tasks.
- `D1`–`D3` are Phase E tasks.
- `DH`/`DI`/`DJ`/`DL` are decisions.
- "checklist A1/C3" means items in `../docs/attachments/checklist.md`.
- `qa-L#` means QA finding `L#` in `qa-oct2/REPORT.md`. These are unrelated to Phase L.

## 1. Sources (client meetings)

|Date|Meeting|Produced|Source|
|:---|:---|:---|:---|
|2026-07-23|Demo validation with Matt and Eman|Phases A–C, E|`../docs/Demo Validation Meeting - Notes.md`, `… - Transcript.md`|
|2026-08-01|Eman sent carrier forms, brochures, questionnaires and contacts|C6/C7 inputs, D3|`../docs/attachments/checklist.md`|
|2026-08-18|Pacific Cross's *written* requirement lists|Phase G|`../docs/attachments/forwarded-email.md`, checklist §D|
|2026-10-02|Module-by-module review with Eman and Matt|Phase H (decisions DH1–DH21)|`../docs/meeting_Notes_Oct_2.md` (authoritative, includes the Tagalog portion); JC's `../docs/Oct2_Task_Assignments_Draft.md` loses on conflict|
|2026-11-20|System walkthrough with Eman|Phase L (§10)|`../docs/meeting_notes_Nov_20.md`; audited digest `../docs/meeting_notes_Nov_20_digest.md`|

## 2. Status snapshot (2026-11-25)

- **Done:**
  - Phases A, B, C, F, I.
  - Phase G except G10. Phase H except the open items in §6.
  - Phase J except J3 step 4b. Phase K except K6 and `qa-L6`.
  - The work listed in §5.9.
- **Actionable now with no external input:** Phase L (§10), except:
  - L6 waits on Eman.
  - L9 needs a check first.
  - L4's spreadsheet step waits on DH6.
- **Client question batch (decided 2026-11-25, not yet sent):**
  - DL1 → August/Matt.
  - L6, DL3, DL4, DL6/DL7 → Eman.
  - Carry-overs: DH6, DH19, DH21, and the brochures from Matt.
- **Highest migration:** `0073_travel_collection.sql`, so the next one is `0074_`. Note that `0041` is still reserved by name for the D1 import schema.

## 3. Conventions for every task

- **Repository per entity.** Clone `lib/repositories/clients/`:
  - 4 files: `*.entity.ts` (camelCase types), `*.repository.ts` (port), `*.repository.supabase.ts` (`toDomain()` + `getSupabaseAdmin()`), and `index.ts` (singleton).
  - Actions never import `getSupabaseAdmin`.
- **Validation is hand-rolled, no zod:** client-side `canSave` plus server-action guard clauses.
- **Migrations:**
  1. Write a numbered SQL file in `supabase/migrations/`.
  2. Apply it with the Supabase MCP `apply_migration`.
  3. Regenerate `lib/supabase/types.ts` with `generate_typescript_types` (R3).
- **Server actions:** `"use server"`, then `getActor()`/`ActionResult<T>` (`lib/actions/context.ts`), then `recordActivity` + `recordAudit` + `revalidatePath`.
- **Navigation:** add screens in `components/hub/shell.tsx` (`ScreenId`, `SCREEN_PATH`, `NAV_*`).
- **Email:** reviewed individual emails send from `admin@pacificinsuranceph.com` through the Gmail API with real attachments (`lib/communications/outbound-email.ts`). This covers:
  - the contact composer and missing-documents requests;
  - billing and the Pacific Cross submission;
  - proposal request/delivery and renewal drafts;
  - the wizard's post-create email and Inbox replies.

  Only Gmail acceptance triggers "sent" workflow effects. Relationship campaigns, bulk payment links and scheduled renewal processing still only *log*.
- **Permissions:** see the Auth rules in §7.
- **Checks:** `npx tsc --noEmit`, `npm run lint`, `npm test` (Vitest 4; it was installed with `--legacy-peer-deps`).
- **QA data:** use tagged synthetic QA records, delete them afterwards, and never touch real clients. Run anything that creates rows only SQL can delete (voucher filing, recording an Inbox attachment) on a development branch.

## 4. Risks and standing rules

|ID|State|Rule|
|:---|:---|:---|
|R1|✅ Resolved 2026-11-04 (`69d9614`, migration `0059`)|Real Gmail sending is live; see the Email convention in §3.|
|R2|Open|D1 needs recency confirmation and real-data clearance. Portal credentials **must be rotated** (not recorded as done) and kept outside the app. C2b is deferred because the discount formula is unavailable.|
|R3|Standing|Regenerate `lib/supabase/types.ts` after every migration.|
|R4|Standing|The Pacific Cross originals are the legally authoritative forms. Samples in `../docs/attachments/` hold real client identity, premium or medical details: never copy them into seeds, migrations or production storage until permission and redaction are confirmed. The illustrative proposal, CAC and TAL samples stay excluded.|

The carrier-library distribution clearance (checklist A1) is **unsigned**. The client decided on 2026-09-07 that it does not block the load. If it is ever refused, run `scripts/load-carrier-library.mjs --apply --unapprove` to deactivate every loaded row.

## 5. Change log — what shipped (final state only)

### 5.1 Phase A–C — Demo-validation requests (2026-07-23 meeting)

|ID|Shipped|Date / ref|
|:---|:---|:---|
|A1|Date of birth is required on New Lead (intake UI + `createLeadAction`) and shown on the profile. A lead needs an email or a mobile number.|`581b82d`|
|A2|Pacific Cross portal button: admin-only HTTPS URL saved in Settings; launch buttons in Settings and on the proposal card.|`581b82d`, `0020`|
|B1|Lead profiles opened from the board carry `?from=prospects` and show a **Prospects** back link through Edit/Cancel/save.|`c6ed348`|
|B2|Call/message actions set Lead Status on the server (reached → Connected; no answer → Attempted). A Gmail-accepted outbound email moves New → Attempted (`0059`); an email that is only logged never advances status.|`c6ed348`, `0059`|
|B3|Drafts persist the full wizard state; **Continue Application** resumes a draft and re-saves the same record.|`c6ed348`, `0021`|
|C1|Commissions is its own nav section (`/commissions`) and still a Payments sub-tab.|`9316b6a`|
|C2a|`Generate Proposal` (Select, Blue Royale) opens the Pacific Cross portal in a pop-up and sets the proposal to Requested (`b0a702c`, 2026-09-26). Uploading the result back, or `Mark Received`, sets Received. Generate is offered at every lead stage (`5f27d05`, 2026-11-13). HMO uses `Request Proposal`.|`c070a29`|
|C2b|In-app proposal calculator: **deferred for V1**. Eman chose the carrier site on 2026-08-24, and the discount formula is unavailable.|—|
|C3|Pacific Cross officer directory in Settings, with recipient pickers. Rose Anne stays inactive until her role and email are verified.|`89708ba`, `0022`|
|C4|Per-application requirement snapshots with Pending/Incomplete/Received/Verified statuses, plus a missing-documents email.|`efea273`, `0024`|
|C5|Completeness column on Applications, counting only Verified required items, with filter and sort.|—|
|C6a|Carrier document library: versioned upload, approval and archive. Composers attach exact approved versions (`communication_library_documents`).|`f53e67f`, `0023`, 2026-08-03|
|C6b|Real binary attachments on Gmail sends; live QA matched SHA-256 hashes on 2026-11-14.|2026-11-04, `69d9614`|
|C7|Workflows reconciled with the carrier forms: per-insured requirements and forms (separate 71–100 form), and a dedicated Travel request. Partly superseded by G2, G3 and G6.|2026-08-03, `0025`, `0026`|
|—|Proposal and Travel portal results can be uploaded back into their records.|2026-09-25|

### 5.2 Phase D + F — Lead Lifecycle audit and fixes (2026-08-10 → 08-17)

The Phase D audit backlog (2026-08-10) was executed as Phase F; **all of it is closed**. QD2 was retracted as a false positive, and QD6 was superseded by QD1c. The final rules are in §7.

|ID|Shipped|Date / ref|
|:---|:---|:---|
|QD1|Advance popup offers only the current and next stage, enforced by the server (`allowedLeadStages()`). It preselects the action-supplied or next stage (`927ba3a`).|2026-08-10|
|QD1c|One Advance path. `Mark Discovery Complete` is retired. `discoveryChecklist()`/`discoveryGaps()` gate the move into `Proposal` and the `Qualified` status (see §7), in both the UI and `advanceLeadAction`.|2026-08-10|
|QD3|One call logger (`overlays/log-call.tsx`: `LogCallForm`/`LogCallModal`, a single `logCallAction` call site). The Engage drawer now handles email only.|2026-08-11|
|—|One email composer (`overlays/send-email.tsx` `EmailForm`, always with a preview). `ClientPicker` replaces `RecipientPicker`.|2026-08-11|
|QD4|`Convert to Application` is the primary button from `Product Selected` onward. Earlier stages get a ⋮ entry with a skip confirmation (`convert-confirm.tsx`), enforced in `createFromWizardAction`.|2026-08-10|
|QD4a|`Save draft` never converts the record; conversion happens on the completing save (step 1b). Four records converted by mistake were reverted the same day.|2026-08-10|
|QD8|`Application Started` is set on the **first `Save as Draft`** (spec rewritten the same day).|2026-08-10|
|QD7|Budget, family size and coverage tier show on Contact properties; Log Call prefills budget and family size.|2026-08-10|
|—|Wizard Step 5 email is gated on the same carrier-attachment rule as every other composer (a pre-flight check in `createFromWizardAction`). No spec makes the attachment mandatory; if the client wants bare sends, relax the rule everywhere rather than exempting the wizard.|2026-08-13|
|—|Advance popup is a compact suggested-transition confirm, with `Adjust details` for exceptions. Follow-up defaults: first outreach +3 days, reply or reached call +1 day.|2026-08-13|
|QD5|`Mark as Nurturing` needs a re-engagement date and is only offered from `Qualified`. The server (`allowedLeadStatuses()`) rejects `Nurturing` from the generic popup; a lead already in Nurturing keeps it while advancing. A reply or reached call returns the lead to `Qualified`.|2026-08-12|
|—|`Unresponsive` is inferred live after 3 unanswered outbound touches from Attempted/Nurturing (`lib/queries/lead-status-inference.ts`). It is never persisted.|2026-08-14, `ab0d758`|
|QD1b|`Mark Lost` lives in the ⋮ menu (`MarkLostModal`) and is re-checked by the server. It is offered for inferred `Unresponsive` leads, and for a `Declined` proposal decision since `28444a3` (2026-08-17).|2026-08-14, `f1b4c69`, `ab0d758`|
|—|Board header shows only `New Lead`, view toggles and filter. Empty states have prompts. Terminology is "Lead Stage / Lead Status". `/leads` redirects to `/prospects`.|2026-08-14/15, `995ddad`, `89ea6da`, `392951e`|
|—|Convert prefills the date of birth (`48ea43b`). Discovery fields are editable on `/clients/[id]/edit` (`551adb2`).|2026-08-15|

### 5.3 Phase E — Data and infrastructure

|ID|Shipped|Date|
|:---|:---|:---|
|D2|Staff logins provisioned. The original "fix Vercel login" item was never a bug.|2026-08-15|
|D3|Carrier library loaded with `scripts/load-carrier-library.mjs`:<br/>• 2026-09-07: 40 source files became 46 rows.<br/>• 2026-09-21: CCAF and Geographical Loading added (`0039`).<br/>• 2026-09-25: CET added (`0040`, `.xlsx` accepted); 49 rows.<br/>Excluded files and the reason for each are in `scripts/carrier-library-manifest.json` → `excluded[]`.|2026-09-07 → 09-25|
|—|Dashboard export (`.xlsx`/`.ods`/`.csv`, `app/api/dashboard/export`).|2026-08-17|
|—|`0037_carrier_rate_catalog` (513 rate rows). All six Reports families live, with audited export that never mixes currencies.|2026-08-26|

### 5.4 Phase G — Carrier requirement reconciliation (2026-08-18 lists)

|ID|Shipped|Date / ref|
|:---|:---|:---|
|G1|BC Flexi recategorized to `Group Medical` by a data migration, so it reaches the HMO/group branch.|`0029`|
|G2|Attestation (face-to-face) and Advisor's Declaration (remote) are mutually exclusive, driven by `required_document_items.sale_channel`. The "Remote-selling confirmation" row was dropped. The template branch's *remote* case was never exercised.|2026-08-19, `0028`|
|G3|Smoker status (Never/Former/Current; only Current triggers the chest X-ray), height (inches) and weight (lbs) are captured. `medicalRequirementDocumentsFor()` is the single trigger. ⚠️ BMI cut-offs (`BMI_THRESHOLDS`) are an *assumption*, open with Eman: Asia-Pacific scale, overweight ≥ 23 and Obese Class 1 at 25–29.9 (WHO uses ≥ 25 and 30–34.9).|2026-08-20, `0a1105c`, `0033`|
|G4|Beneficiary name, birthdate, relation and contact on applications and dependents. `beneficiaryIdDocumentFor()` is shared by server and preview.|2026-08-20, `40df0d0`, `0034`|
|G5|FlexiShield first-layer HMO cover is captured into the existing `external_coverage` table, per client (`lib/repositories/external-coverage/`). `existingPC` was deliberately left in place.|2026-08-20, `538c445`|
|G6|FlexiShield has its own requirement template (Schedule of Benefits, first-layer Certificate of Coverage) and drops TAL/CAC. One confirmation from Eman is outstanding (checklist §C).|—|
|G7|`group_members` gained the Corporate Enrollment Template (CET) fields.|`0030`|
|G8|Claim requirements: `claim_requirements` (`0031`), the NOC page-4 IP/OP templates (`0032`), and an overlay.|—|
|G9|BC Flexi requirements are phased: 4 "For proposal" items, then 13 "Once the group agrees" items, activated by `Mark agreed`. Five of the 13 have no template to send. A fresh Group HMO now also creates its `applications` row.|2026-08-24, `0035`|

### 5.5 Phase H — Oct 2 module review

|ID|Shipped|Date / ref|
|:---|:---|:---|
|H0|All client and lead data wiped (DH1) and reference counters reset (DH2), using `scripts/clear-client-data.mjs`. Backup (contains PII): `~/pacific-insurance-backups/clear-client-data-2026-10-06T06-00-45-607Z/`.|2026-10-06|
|H1a|Coverage tiers are the catalog's per-product tiers (`lib/coverage-tiers.ts`, `CoverageTierSelect`). The D1 import must write these exact strings.|2026-10-06|
|H1b|Select Plus (aggregate, annual reset) vs Select Standard (per illness, depleting) is explicit end to end (`lib/products/select-variant.ts`).|2026-11-06, `191fd9b`, `0060`|
|H1c|Policies card on the profile; `updatePolicyAction` edits number, product, plan, mode and currency, with an audit trail.|2026-10-06, `eda87a4`, `edadc59`|
|H1d|`Archived` client status: hidden from lists, pickers and KPIs; still searchable and shown on the profile.|2026-10-06, `f12470c`, `0043`, `614ae17`|
|H2a|Payment frequency (Annual/Semi-annual) is required on Generate Proposal and prefills the wizard.|2026-10-06, `206792c`, `bebb83f`, `4aab447`, `0044`|
|H2b|The "details to encode" list mirrors the portal's inputs and flags missing required fields.|2026-10-06, `206792c`|
|H3a|New Application requires a product in Step 1, previews the product's full requirement set, and opens Requirements after create (DH8). `0045` re-points the BC Flexi template.|2026-10-06, `ba1dfce`, `514775e`|
|H3b|Draft-only items verified: "Blue Royale shows HMO list" did not reproduce (DH9).|2026-10-10|
|—|Internal **medical-review** step (agency clearance for a declared pre-existing condition) added to the application workflow.|2026-11-06, `0061`|
|H4a|"Issue policy" became **Log policy copy**, with an optional PDF filed as a `Policy Copy` document.|2026-10-06, `eda87a4`|
|H5a|Renewal rows are generated from Active policies by a trigger and service RPC; Admin `Sync policies` backfills.|2026-10-10, `0047`|
|H5b|`notice_received_date` per renewal; receipt moves the status Upcoming → Notice Received only.|2026-10-10|
|H5c–e|Configurable renewal email rules (Settings → Notifications) and a queue that creates staff tasks and drafts (DH10).<br/>• Cron `/api/cron/renewals` runs at 00:00 UTC (08:00 Manila).<br/>• Production activation needs `CRON_SECRET` set in Vercel and a deployment; neither is recorded as done.|2026-10-10, `0048`|
|H6a/g|New travel quote preselects `TravelSafe` (H6a) and defaults to New Insurance Application (H6g, `b5f0a68`).|2026-10-06|
|H6b/c|Travel is two steps: Client, trip & requirements → Review & create (DH11). Existing-client picker fills visibly, never silently (DH12).|2026-10-06, `b5f0a68`|
|H6d|Requirement rows use the shared picker: `Upload from device` or `From email attachments`.|2026-10-06; expanded 2026-11-03|
|H6e|Travel primary originals plus optional supplementary references linked from the Inbox (`Record from Inbox`/`Change`/`Unlink`). An Inbox correction is blocked while a link exists. Recorded as not deployed on 2026-11-09.|2026-11-09, `0067`|
|H6f|Travel portal payment method (Card/GCash/OTC).|2026-10-06, `ff1e088`, `0046`|
|H7a|Claim types in Eman's order: Reimbursement, IP, OP, ER, Overseas ×4, Travel (DH13 interim mapping).|2026-10-06, `6eb86ac`|
|H7b|The claim's policy is locked when exactly one eligible policy fits; otherwise a dropdown of carrier numbers (DH14).|2026-10-06|
|H7c/d|Claim workflow (`claim-workflow.tsx`): Claim details → Requirements → Email Pacific Cross. `Change claim type` is allowed only while every item is Pending.|2026-10-06 (`2f657f3` fix) / workflow modal 2026-10-07|
|H7e|Shared **Email Pacific Cross** step for applications and claims. It sends through Gmail with the checklist originals attached; the record is submitted only after Gmail accepts it. ZIP download and copy text are conveniences.<br/>The application workflow has six steps: Requirements → Medical review → Email Pacific Cross → Pacific Cross reply → Payment → Log policy copy.|2026-10-07 → 11-06|
|H7f|Claim submission mode (hard/soft copy) and documents-received date.|2026-10-06, `91d5e21`, `0046`|
|H8a|Awaiting payments are created from application billing, standalone policy copies and renewals (`0049`).|2026-10-19|
|H8b|Payment Source column links to the source record.|2026-10-06, `528cdd0`|
|H8c|PHP and USD are kept as recorded end to end and never summed or converted (DH15).|2026-10-19|
|H8d|Semi-annual renewals create two half-premium installments (`0050`). The policy's payment mode takes precedence over the lead's H2a frequency.|2026-10-19|
|H9a|`commission_rates` by product × New/Renewal, effective-dated and admin-editable (rates in §8).|2026-10-06, `f12470c`, `aef5877`, `0042`|
|H9b/c/e|`lib/commissions/compute.ts` `computeCommission()` (centavos, with tests) and a "Show breakdown" toggle per row.|2026-10-06, `004fe44`, `58c04e5`|
|H9d|Carrier commission vouchers are filed as received PDFs only (DH17).|2026-11-06, `0062`–`0064`|
|H10a|A draft re-save can no longer overwrite an existing client (`buildDraftClientPatch`).|2026-10-06, `efc7996`|
|H10b|Unfinished travel quotes listed on the Travel page.|2026-10-06, `16c660a`|
|H10c|Real disabled state on `Btn`; wizard section cards.|2026-10-06, `4270169`|
|H10d|Status dot on every requirement row.|2026-10-06, `52d4711`|
|H10e|Optimistic requirement status saves.|2026-10-06, `04871f0`|
|H10f|A failed save reverts only its own row.|2026-10-06, `91d5e21`, `10e155f`|

### 5.6 Phase I — Invite-only staff accounts

I1–I9 shipped on 2026-11-12 (I7, the dashboard config, on 2026-11-14). Migration `0068_user_invitations`.
- **Who invites:** Owner only (`requireOwner()`).
- **Allowed email domain:** `STAFF_EMAIL_DOMAINS`. It allowed both domains until J2 and has been `pacificinsuranceph.com` only since. Since `74294d5` (2026-11-17), staff invite by Workspace username with the domain fixed.
- **Invite flow:**
  - The link is built with `generateLink({type:"invite"})`; only `hashed_token` is used. It is sent through the Gmail API, and a copy-link fallback is always shown.
  - The link goes through `/auth/confirm` to `/set-password` (minimum 12 characters).
  - Resend issues a new link and kills the old one. Revoke works only for never-activated users.
- **Status gating:** `Invited` and `Inactive` users are gated in the layout, in `getActor` and at sign-in.
- **Configuration:** Email OTP expiry is 86400 s; `APP_URL` is set in Vercel; `/auth/confirm` and `/auth/callback` are on the redirect allow-list.
- **Not available:** leaked-password protection. It is a Pro-plan feature and the project is on Free.

### 5.7 Phase J — Google Workspace sign-in

|ID|Shipped|Date|
|:---|:---|:---|
|J1|Workspace `CRM Staff` OU with 2SV enforced; `eman@` created; `matt@` is an alias of `admin@` (DJ8).|2026-11-16|
|J2|Staff emails migrated with `scripts/migrate-staff-emails.mjs`; the old "Admin" user retired.|2026-11-16|
|J4|Separate "CRM Sign-In" OAuth client. Its secret is held only in Supabase.|2026-11-16|
|J5|Supabase Google provider with **signups off**. SMTP deferred (DJ6).|2026-11-16|
|J6|Google login and `/auth/callback` (`lib/auth/google-sign-in.ts`; the Workspace `hd` claim is required).|2026-11-16|
|J3|Invite email copy uses `STAFF_ROLE_LABELS`. Google sign-in is not advertised until step 4b is proven.|2026-11-17|
|J7|`../docs/staff-onboarding.md` (onboarding and offboarding: deactivate in the CRM **and** suspend in Workspace).|2026-11-17|
|J8|Production checks: Matt and Eman via Google; a personal Gmail account refused. The never-invited and deactivated Google negatives were not run.|2026-11-17|
|J9|Agent row scoping (rules in §7).<br/>The QA agent `qa-agent-j9@` was left Inactive.<br/>Admin-only **Assigned agent** control on the Contact Profile (`dc08ff7`).|2026-11-17|

### 5.8 Phase K — Oct-2 QA fixes (recorded run 2026-11-12/13)

|ID|Shipped|Date / ref|
|:---|:---|:---|
|K1|Money keeps its recorded currency everywhere (`money()`, `moneyTotals`); dashboard revenue is per currency.|2026-11-13|
|K2|Client search matches full names (AND across tokens).|2026-11-13|
|K3|"View as" narrows the Renewals and Travel surfaces.|2026-11-13|
|K4|Claim workflow fixes. Items Received without a file are listed "(to follow)" and no longer block sending.|2026-11-13|
|K5|Commissions: pending-rate link, and Agent preview hides mutations.|2026-11-13|
|K7|Papercuts: dialog a11y, loading states, policy PDF opens in a new tab, travel traveler fill, proposal tracked at any stage.|2026-11-13, `5f27d05`|
|K8|QA findings `qa-L7`, `qa-L9`, `qa-L10`, `qa-L11` and `qa-L16`, plus stale picker rows. `qa-L6` is still open.|2026-11-17, `f3127b6`|
|K9|`BlockedNotice` (`overlays/still-needed.tsx`): blocked actions name what's missing and jump to the field. Used by the wizard and every `WorkflowFooter`, including the claim's required documents.|2026-11-20, `1bf5082`|
|K10|`Continue draft` no longer leaves a stuck dialog (`OverlayProvider` remounts on `open()`).|2026-11-20, `5feccab`|

### 5.9 Shipped after the last plan update (2026-11-20; from git log, not recorded here before)

|Shipped|Date / ref|
|:---|:---|
|Invite by Workspace username with a fixed domain|2026-11-17, `74294d5`|
|Proposals: a `Client accepted` shortcut from Record decision to Advance|2026-11-19, `752722c`|
|Proposals: prompt for the PDF when the portal closes, file it from tracking, match portal fields|2026-11-19, `3f404e6`|
|Requirements: preload email attachments and explain what to attach|2026-11-19, `28d152e`|
|Email: Write and Preview share one box; attachments fold|2026-11-19, `1e02b65`|
|Dashboard restyle: one work card with side tabs, recent activity in a drawer|2026-11-19, `61a3bbc`…`25f55fb`|
|Accessibility: an 11px type floor and 4.5:1 contrast; `DESIGN.md` recorded|2026-11-19, `25e47b2`, `394ba30`, `3f50f43`|
|Agency-wide Sent mailbox under Email → Sent|2026-11-20, `ecf3b78`, `0069`|
|Renewal cycles can be completed or lapsed, with retained reporting. The queue shows one row per policy, opens on unfinished cycles, and prefills a straight annual expiry.|2026-11-20, `7279ae9`, `0070`, `6d1307d`, `12f9a6d`, `1de9058`|
|Missing carrier notices are flagged, with one follow-up|2026-11-20, `7590094`, `0071`|
|Travel application form filed under TravelSafe|2026-11-20, `581b899`, `0072`|
|Proposal tracking completes once the lead moves past Proposal|2026-11-20, `30cfb8c`|
|Unfinished wizard drafts in the dashboard's Applications queue tab|2026-11-20, `fe4bc80`|
|Client's Travel payment recorded inline in the Travel workflow|2026-11-21, `19ea77c`, `0073`|

## 6. Open items

### Waiting on Eman / Matt / team

|Item|What is needed|
|:---|:---|
|**D1** Client workbook import|Received 2026-08-24: 15 sheets, 105 non-blank Masterlist rows. **No importer exists.**<br/>**From Eman:** confirm the Oct-2024 workbook is current; the corrected policy numbers in the Conflicts tab; the archived-client flags and the updated sheet (which includes new client Faye Kang).<br/>**Then:** real-data clearance, profiling, mapping, dedup against existing contacts, exception report, reversible dry run reconciled to control totals, Eman's approval, import.<br/>**The importer must:** write the exact H1a tier strings and map the sheet's archived flag to `Archived` (H1d). It must never infer policy status, completeness or payments.<br/>Staging rules: `../docs/attachments/SPREADSHEET-STATUS.md`. Proposed 2026-11-09, awaiting Matt: Eman runs the import in the app under `../docs/sensitive-data-handling-proposal.md`. Bulk "Assign to…" on Clients is worth adding first.|
|**H1e** Policy Schedule 2 extraction|Gated on the **NDA** (JC is chasing it), then Eman's password-free PDFs. Output goes to `Policies_Staging`/`Insured_Persons_Staging` with lineage and feeds D1. Under the same proposal, developers build on fake PDFs and Eman confirms the extracted fields in the app.|
|**H2c** Updated carrier applications and brochures|The application forms and CCAF arrived 2026-11-20 and are loaded under **L4/L5** (§10). **Brochures are still owed by Matt.** DH6 is still open.|
|Renewal timeframes|DH10's offsets are configurable defaults. Eman and Matt still owe the final timeframes.|
|Renewal attachment assets|The renewal-notice sample arrived 2026-11-20 (`../docs/attachments/renewals/`). The endorsements, amendment form and reinstatement form still await permission.|
|**K6** Double Awaiting payment on standalone Log policy copy|**DH21**.|
|**H9f** Travel commission netting|**DH19**: does the agency already pay net of commission at the portal?|
|**G10** Pre-approvals|Is a pre-approval its own record (reference number + statuses) or paperwork attached to the claim?<br/>If it is its own record: copy `claim_requirements` (`0031`) and add a fourth requirement FK to `documents`. Its check already allows "at most one non-null".<br/>Never key it on `claim_id`.|
|Proposal Information Sheet (BC Flexi)|Checklist C3: who fills it in? It is marked internal-only, so keep it out of the library until answered.|
|**J3 step 4b**|Prove that an *Invited* user's first sign-in can be with Google (DJ5 is untested for this case). Needs a throwaway Workspace seat or the next hire. Until then the invite leads with the link.|
|`qa-L6`|Renaming the `email_templates` row "Policy issued" is a wording choice for Eman/Matt.|
|Team|• **JC:** Thea's contact and preferred wording; the NDA; reconcile Client_Staging (159) against the Master List (105).<br/>• **Joshua:** send the team the list of what the migration needs.|
|Assumptions to confirm|• G3 BMI thresholds.<br/>• G4: Select/Blue Royale forms have no beneficiary field, yet the lists ask for the beneficiary's ID.<br/>• G6 confirmation.<br/>• DH16 VAT basis (finance, before go-live).<br/>• H7e: the illustrative proposal = the lead-stage proposal; the OR number comes from the service invoice, and a provisional receipt is only proof of payment.|
|Renewals & Claims deep-dive|The client's requested next meeting topic after the import.|

### Parked / deferred / not requested

- **Parked:**
  - H2d: auto-detect received proposals (DH7). Inbox ingestion exists; the automatic decision does not.
  - H4b: auto-log policies from the agency mailbox. The original revisit triggers (new address live, R1) are met. Policy PDFs are still password-protected, so this stays manual.
- **Deferred:**
  - C2b: in-app proposal calculator.
  - DJ6: Supabase custom SMTP, together with a password-reset page. The app password is a standing key to the mailbox.
  - Disabling password sign-in globally (DJ7).
- **Production steps not recorded as done:**
  - `CRON_SECRET` + deployment for H5e.
  - H6e deployment.
  - Portal credential rotation (R2).
- **Never exercised in the QA run:** real Staff/Agent logins (only the persona preview was used) and live cron steps.
- **Known holes, accepted for now:**
  - Picking a lead through the wizard's *Existing client* picker skips `canConvertLead`. The jump is logged.
  - Three Travel beneficiary inputs are never rendered.
  - H6a still prefills by display name rather than `source_key`.
  - `candidateLeadCommunications()` on `/prospects` stays agency-wide; it only feeds inference for already-scoped leads.
  - Agent filters build an `in (...)` list of client ids. Revisit if agents reach thousands of clients.
  - Three QA/Playwright Owner rows can still invite until they are cleaned up.
- **Noted, not requested:** WYSIWYG email template editor.
- **Lower-priority cleanup:** [`docs/archive/future-refactor.md`](docs/archive/future-refactor.md).

## 7. Rules in force (do not regress)

**Lead lifecycle** (`../docs/lead-stage-status.md` + `-example.md`):
- Stages move forward one at a time, or to Lost. Every status change is tied to an action.
- Moving into `Proposal` or setting `Qualified` requires budget, family size, product and coverage tier. Select products also need the Plus/Standard variant (H1b). The server also gates the move into `Product Selected`.
- `Nurturing` is entered only through `Mark as Nurturing`, from `Qualified`, with a re-engagement date.
- `Unresponsive` is inferred, never set by hand or persisted.
- `Lost` is reached from inferred `Unresponsive` **or** a `Declined` proposal decision.
- `Application Started` = the first saved draft. A draft never converts, and an `Inquiry Only (Lead)` application never converts. Convert below `Product Selected` needs the skip confirmation.
- Drafts stay on the Applications register but are excluded from the "In progress" stat.
- Proposal actions (Request, Mark Received, Record decision) appear only at the `Proposal` stage. An existing proposal status stays visible and completes after the lead moves on.
- A later proposal decision is never reset by a receipt (`0054`).

**Must stay deliberate (never automate):**
- the stage advance itself;
- `Mark as Nurturing` and `Mark Lost`;
- discovery completion;
- classifying the Pacific Cross reply (the app never infers conforme, extra requirements or approval).

**Money:**
- Never sum or convert across PHP/USD.
- Commission = premium × 0.88 (`VAT_BASE_FACTOR`, DH16 assumption) × rate, minus 10% withholding tax. Client examples: ₱250,000 Blue Royale renewal → ₱39,600; ₱134,000 Select → ₱21,225.60.
- Filing a voucher never changes money or rate snapshots and never regresses Paid.

**Renewal engine:**
- Due dates use Asia/Manila.
- Logging a draft never delivers email and never advances the renewal.
- Migrations and page loads never backfill.

**Requirements:**
- Server snapshot and client preview share one builder each: `medicalRequirementDocumentsFor`, `beneficiaryIdDocumentFor`, the keyed requirement builder.
- Received ≠ Verified; completeness counts only Verified required items.
- Attestation and Advisor's Declaration are alternatives (`sale_channel`).
- Files from a previous trip are never inherited automatically.

**Travel references (H6e):**
- A source is identified by message ID + part ID, never by filename.
- Foreign-client and other-trip sources are rejected.
- No fake `documents` rows and no historical-mail backfill.
- The `Issued` policy-number gate stays.

**Carrier library:** `matchCarrierForm` takes a product's first eligible `Application Form`. Keep exactly one active form per product and age band.

**Email:** composers attach exact approved library versions. "Sent" means Gmail accepted the message. The carrier-attachment gate applies everywhere, including the wizard.

**Auth:**
- Invite-only (Owner); Workspace domain only; Google signups off; a missing `hd` claim is rejected.
- Role labels: UI Admin/Staff/Agent = DB `Admin`/`Assistant`/`Viewer`. Invites never create an Owner. Admins can edit roles and status but cannot invite.
- **Agent scope** (`lib/auth/agent-scope.ts`; the real DB role decides, never the persona preview):
  - A record belongs to an agent when its client's `assigned_user_id` is that agent.
  - Group accounts use their own `assigned_user_id`. Tasks count when assigned to the agent or on one of their clients.
  - Records an agent creates are assigned to them. Agents cannot reassign clients.
  - An agent's document upload must name one of their clients.
  - Another agent's record returns not-found.
  - Agents may log relationship campaigns to their own clients.
- Staff and Admin see all records.
- **`admin@pacificinsuranceph.com` is both the shared mailbox and Matt's login (DJ8):**
  - Never change its password; that disconnects Gmail.
  - Matt's second factor is needed to reconnect Gmail. After any 2SV or password change, run Settings → Gmail connection → Check connection.
  - Anyone holding the credential acts as Matt.
  - Mail sent to the `matt@` alias lands in the CRM Inbox.

## 8. Decision register

✅ = decided. Everything else is open.

|ID|Decision|State|
|:---|:---|:---|
|DH1|H0 wipes all clients and leads, including website-created ones. This supersedes D1's preservation rule.|✅ 2026-10-06|
|DH2|Reset all reference counters except `USR`. Leave the seed migrations `0013`/`0014`/`0016` as they are; note that a fresh `db reset` re-seeds demo data.|✅ 2026-10-06 / 2026-11-25|
|DH3|Per-product tiers. Select Plus: Ward / Semi-Private / Private 2M, 3M, 5M. Select Standard: Ward / Semi-Private / Private 2M. Blue Royale: Plan A / B / C.|✅ 2026-10-06|
|DH4|Group tiers (`Standard/Premium/Executive`) are left alone.|✅ 2026-10-06|
|DH5|Recommendation: store the Select limit *basis* and take the amount from the plan. Implemented by H1b (2026-11-06); never formally ticked.|Implemented|
|DH6|Which spreadsheet lists the updated applications and brochures (`../docs/REQUIREMENTS-matrix.xlsx` or the client workbook)?|Open: ask JC/Eman|
|DH7|Park proposal auto-detection; manual upload-back is V1.|Parked|
|DH8|Require a product in Step 1 and open Requirements after create.|✅ 2026-10-06|
|DH9|"Blue Royale shows HMO list" did not reproduce (H3b, 2026-10-10). A medical-review step was later built (2026-11-06, `0061`).|Resolved by H3b + `0061`|
|DH10|Renewal engine: Vercel Cron queues staff tasks and drafts. Receipt email immediately; client reminder −30 days; missing-notice request −60 days; premium breakdown −60 days. The offsets are configurable; the final timeframes are still owed (§6).|✅ 2026-10-10|
|DH11|Travel uses Eman's two steps.|✅ 2026-10-06|
|DH12|Existing-client dropdown plus manual entry; no silent autofill.|✅ 2026-10-06|
|DH13|Interim: ER / Overseas ER → In-Patient; Reimbursement / Overseas Reimbursement → Out-Patient. Travel has no generated list. Pending Eman's lists.|✅ interim|
|DH14|Lock the claim's policy when exactly one eligible policy fits.|✅ 2026-10-06|
|DH15|Keep the recorded currency; no FX conversion.|✅ 2026-10-19|
|DH16|VAT base `× 0.88`, per Eman's examples. Strict `÷ 1.12` would give ₱40,178.57 instead of ₱39,600.|⚠️ Assumption: finance to confirm|
|DH17|Vouchers: file the carrier's originals only.|✅ 2026-11-06|
|DH18|Vitest is the test runner.|✅ 2026-10-06|
|DH19|Is travel commission already netted at the portal?|Open: ask Eman|
|DH20|JC's "₱150,000 threshold" VAT rule: dropped (unsourced).|✅ 2026-11-25|
|DH21|Standalone Log policy copy creates two Awaiting payments (the drawer's row + the `0050` "installment 1 of 1"). Keep one, or both with a "next cycle" label?|Open: Eman/Matt (deferred 2026-11-13)|
|DI1–DI5|• Owner-only invites.<br/>• Agency domain(s) enforced on the server; `.com` only since J2.<br/>• `generateLink` + Gmail API + copy-link.<br/>• The invitee sets their own password.<br/>• SSO after password activation.|✅ 2026-11-12|
|DJ1|Workspace account first → CRM invite → first Google sign-in activates. Neither system creates accounts in the other.|✅|
|DJ2|A separate sign-in OAuth client (`openid email profile`), not the Gmail client.|✅|
|DJ3|Google provider on, signups off, identity auto-linking on.|✅|
|DJ4|Domain enforced three times: Internal consent screen, `hd` on the authorize request, and a callback check (a missing `hd` is rejected).|✅ 2026-11-16|
|DJ5|An Invited user who signs in with Google is activated without setting a password.|✅ decided; untested (J3 step 4b)|
|DJ6|Supabase custom SMTP via Workspace for password-reset and email-change mail.|Deferred|
|DJ7|Password sign-in stays enabled for `admin@` and the QA/Playwright accounts. Disabling it globally is a later decision.|✅|
|DJ8|Matt signs in as `admin@pacificinsuranceph.com` (`matt@` is an alias). His CRM user (`73c3e291…`) kept its history; the old "Admin" user was retired.|✅ 2026-11-16|
|—|Agents may log relationship campaigns to their own clients.|✅ 2026-11-17|

**Commission rates (H9a seed).** HMO and FlexiShield rates are pending from Eman.

|Product|New business|Renewal|
|:---|---:|---:|
|Select Plus / Standard|20%|20%|
|Blue Royale|22.5%|20%|
|Travel|30%|30%|

## 9. Verification

- **Run the app:** `npm run dev`.
- **Playwright E2E:** the Playwright test account has been **Inactive** since 2026-11-17.
  1. An Admin reactivates it in Settings → Team.
  2. Run `npm run auth:playwright`.
  3. Deactivate the account again afterwards (`AGENTS.md`).
- **After any migration:** confirm `lib/supabase/types.ts` regenerated and that `tsc`, lint and tests pass.
- **Permission-sensitive changes:** verify with a real Agent session as well as an Owner session. The persona preview is not proof.
- **Gmail-sending changes:** verify the message was accepted by Gmail and the attachment hashes match. Never send to real clients.

## 10. Phase L — Nov 20 system walkthrough (2026-11-20, open)

Eman drove the app himself through the dashboard, tasks, leads and applications.
- Source: `../docs/meeting_notes_Nov_20.md`. The audited digest `../docs/meeting_notes_Nov_20_digest.md` adds code anchors and corrects the raw notes.
- `L1`–`L16` = `N20-01`…`16` and `DL1`–`DL7` = `N20-D1`…`D7` in the digest. `L17`, `DL8` and `DL9` exist only in this plan.
- Received files and their paths: digest §1.

**Facts established:**
- Eman fills the six-step wizard only *after* the client's completed form arrives, so data is entered twice. This is the same issue as Travel on Oct 2.
- Current renewal payment practice:
  1. The renewal notice is sent. Occasionally the available payment modes are sent too; Eman says he sends them based on the client's last payment.
  2. The client sends a CCAF, a bills-payment/online receipt, or a bank proof of payment.
  3. Eman replies to confirm receipt, and gives a provisional receipt for CCAF payments.
  4. Eman forwards the client's email and his confirmation to Pacific Cross as renewal or new business.
- The sample renewal notice comes from `noreply-pacific@pacificcross.ph`, as the advisor's copy (relevant to any Inbox matching rule).

**Tasks** (`IL` = do it in Impeccable Live with the user):

|ID|Change|Anchor|
|:---|:---|:---|
|L1|Every email step: several To addresses plus a `CC` field, typed freely as well as picked from the dropdown.|All send/email modals, `lib/communications/outbound-email.ts`|
|L2|`Send Renewal Notice`:<br/>• Attach the renewal notice by upload or by linking it from an Inbox email.<br/>• Autofill the recipient from the client record.<br/>• Show a hint when the client has no email.|Send-renewal-notice modal; Inbox attachment-link pattern (`../docs/web/modals.md`)|
|L3|✅ 2026-12-02 Redesign the Inbox. `IL`|`/inbox`|
|L4|Load the unified Medical Plan Application Form (Regular + Overage; one form now covers Select and Blue Royale) as new library versions. Match by product, variant and age band, and update `carrier-library-manifest.json`. Keep one active form per product and age band (`matchCarrierForm`, §7).<br/>**Old per-product forms are deleted (2026-11-25).** Rows referenced by a sent communication can't be deleted (`communication_library_documents` FK is `ON DELETE RESTRICT`, `0023`), so archive those. Deleting a row sets `carrier_form_library_id`/`source_library_document_id` to null on past applications (`0025`).<br/>This covers H2c's application-form half; brochures and the spreadsheet step (DH6) stay with H2c.|`scripts/load-carrier-library.mjs`, `document_library`|
|L5|✅ 2026-12-02 Replace the 2022 CCAF with the 2025 version. The library actually held an undated 2024 save (identical wording and layout), now Inactive. The 2025 file is filed under TravelSafe **and** Select, Blue Royale, FlexiShield and BC Flexi, so medical renewal emails can attach it. Loaded with `scripts/load-carrier-library.mjs --only=ccaf` (new manifest field `replacesObjects`); no migration.|Library row from `0039`|
|L6|Make the six-stage application's Requirements screen consistent with the other applications' requirements page. **First confirm with Eman** which surface he means (wizard Step 4 or the workflow's Requirements step) and which page is the reference.|`application-requirements.tsx`|
|L7|After `Create & request documents`, the wizard closes and the six-step Application workflow opens at "Step 1 of 6 · Requirements", which looks like the wizard restarting. Add a transition screen first (e.g. "You are now in the Requirements Request process" + `Begin`).|`wizard/new-application.tsx`, `workflow-shell.tsx`|
|L8|✅ 2026-12-02 When the wizard opens through `Convert to Application` from Product Selected, its step rail looks inactive. Show progress, e.g. a segmented outline around each step number. `IL`|Wizard step rail|
|L9|Disabled submit on claims requirements must say what's missing; Eman couldn't tell why it was greyed out ("kailan ito mag…"). K9 (`BlockedNotice`, shipped the same day) already covers the claim's required documents, so first check that it answers his case. If it doesn't, extend it, including the Application and Travel workflows.|Claim workflow; `overlays/still-needed.tsx`|
|L10|Let users remove an uploaded requirement attachment, following DL8.|Requirement checklists|
|L11|Uploaded proposals: add `Delete` (styled confirmation) next to Replace, following DL9. Replacing already keeps the old file as `Replaced`.|`prospects/actions.ts`, proposal card|
|L12|Open proposals and documents from the client page in a new tab.|`proposal-card.tsx`, `records-cards.tsx` (links have no `target`)|
|L13|`Add lead` from a kanban column preselects that column's stage.|`screens/prospects/board-view.tsx` (`openPageModal("new-lead")`)|
|L14|✅ 2026-12-02 Repolish the lead board. `IL`|`screens/prospects/board-view.tsx`|
|L15|Freeze the name column in wide tables (Clients, Applications and other lists). Eman scrolled sideways on a square window to find a client.|List tables|
|L16|Replace the native `confirm()` dialogs with the app's styled confirmation dialog.|`delete-client-button.tsx`, `documents-list.tsx`, `wizard/new-application.tsx`, `contact-profile.tsx`|
|L17|(From DL5.) In the Inbox, flag mail from `noreply-pacific@pacificcross.ph` with a suggested record. Staff confirm through the existing `Record from Inbox`. Never file automatically.|Inbox, `lib/gmail/review.ts`|

**Decisions:**

|ID|Decision|State|
|:---|:---|:---|
|DL1|One shared email account, or one per person?|**Provisional:** keep the unified `admin@` account, pending August and Matt.<br/>The Apr 10 discovery meeting recommended separate accounts; `admin@` is an implementation choice (DJ8).<br/>Still undecided: sender address, reply routing, which mailboxes are read, and visibility.|
|DL2|Eman uploads the client's filled-in application form and it autofills the wizard.|**Parked (2026-11-25)** until Eman says what format clients return (filled .docx, scan or paper).|
|DL3|`Medical notes` is required when Pre-existing = Yes (wizard Step 3). Should it be optional?|Confirm with Eman; unassigned.|
|DL4|Payment channel and a "company accounting" option for Travel payments.|Meaning unclear; confirm with Eman.|
|DL5|Capture attachments from insurer emails for reuse.|✅ 2026-11-25: **suggest only.** Mail from `noreply-pacific@pacificcross.ph` is flagged with a suggested record; staff confirm with `Record from Inbox`. Nothing is filed automatically.|
|DL6|Model the renewal payment flow (payment modes, proof, acknowledgment, forwarding, reminders, payment instructions)?|Discussed, not requested; scope with Eman.|
|DL7|Issue or track provisional receipts for CCAF payments?|Discussed, not requested; scope with Eman.|
|DL8|L10: removing an attachment.|✅ 2026-11-25: allowed at any status. A Verified or Received item drops back to Pending, with an audit note giving the previous status. An Inbox-linked file is only unlinked; the email and its stored original stay (`0052`/`0057` FKs are `RESTRICT`).|
|DL9|L11: deleting the only proposal PDF.|✅ 2026-11-25: the file is permanently deleted (Storage object + `documents` row) and the status goes back to Requested, with an audit row. A PDF filed from the Inbox is unlinked rather than deleted (`0052` FK is `RESTRICT`).|

### Appended follow-ups from `../added-plans.md` (2026-11-26)

Append-only additions; the existing Phase L entries above remain unchanged.

|ID|Current status|Remaining work / acceptance|
|:---|:---|:---|
|L6 clarification|Open. The reference is Travel Insurance's requirements and documents styling.|Match the normal six-step Application workflow's Requirements and documents components to Travel Insurance. This clarifies the existing L6 task rather than adding a duplicate. Preserve application-specific requirements, statuses and workflow behavior.|
|L18 — Client policy product names|Partial. The client profile's Policies card already shows product and plan names; the Clients list does not show policy product names.|Show the product names from the client's policies in the Clients list. Support multiple policies without substituting the lead-only `Product interest` field; retain the existing profile display.|
|L19 — Upcoming renewal date filters|Partial. Active policies already generate renewal rows, with upcoming/overdue tracking independent of carrier notice receipt.|Add date-range and specific-month filters to the Renewals page using the renewal due date. Upcoming renewals must remain visible before a carrier notice is received; retain the existing status filters and due-date sorting.|

### Phase L first wave — implementation and verification (2026-11-26)

L11, L12, L13 and L16 are implemented and integrated; **authenticated browser acceptance is
still blocked**, so this wave is not recorded as fully verified.

- L12: authenticated client-page document/proposal links open new tabs; record links unchanged.
- L13: column-specific, validated editable stage prefill; global New Lead / New defaults retained.
- L16: styled, duplicate-guarded confirmations; React form action context and wizard Escape guarded.
- L11 / DL9: real Admin/Owner permission, client-first atomic removal/reset with retained Inbox
  originals; explicit Storage-cleanup partial failure. Replacement uses the same client lock.
  Hosted migration `0074_delete_proposal_pdf` applied; both RPC types regenerated.
- TypeScript passed; 570 tests passed. Lint has one error in untouched
  `components/inbox/correction-control.tsx:167` (unescaped apostrophe), plus 17 warnings.
- Rollback SQL and both sequential serialized outcomes passed; no lasting fixtures.
  No two-connection race was run without a safe development database.
- The QA account is still Inactive, saved auth is absent, and `/prospects` redirects to login.
  No account was reactivated. Remaining browser scenarios and SQL evidence are in `TESTING.md`.

### Phase L second wave — implementation and verification (2026-11-26)

L7, L10 and L15 are implemented and integrated; **authenticated browser acceptance remains
pending**, not passed. Earlier L11/L12/L13/L16 acceptance is not closed by this wave.

- L7: saved-application transition before Requirements, including the reviewed-email continuation;
  single creation, drafts, staged warning and Travel paths retained.
- L10 / DL8: real active Admin/Owner atomic detach/reset, retained Inbox originals/email,
  prior-status audit, lazy attachment lists and explicit post-commit cleanup warning.
  Hosted `0075_requirement_attachment_removal` (`20261126072729`) applied and RPC type regenerated.
- L15: actual-index identity-column pinning across shared/raw record lists; order/export unchanged.
- TypeScript passed; **599 tests / 48 files passed**. Lint retains only the known untouched
  apostrophe error at `components/inbox/correction-control.tsx:167` and 17 warnings.
- Rollback SQL assertions passed; zero retained QA clients/auth users/documents/test schemas.
  No two-connection race, paid branch, email, Storage mutation, push or web deployment.
- The existing QA account now reads Active/Owner; local QA credentials and saved auth are empty.
  Dedicated localhost `/applications` reaches login; authenticated acceptance is blocked.
  No account state changed. The single wave verification server was stopped.
- Full pending browser scenarios and SQL evidence are recorded in `TESTING.md`.

### Phase L third wave — implementation and verification (2026-11-26)

L6, L18 and L19 are implemented, integrated and pushed (`3da909a`); **browser acceptance is
pending** and will be done by the owner. No migration; the next local number stays `0076`.

- L6: Application Step 1 requirement rows now use Travel's row styling: `p-3` padding,
  12.5px/11px text, the shared `INPUT` status select, and controls that stack on narrow screens
  with no attachment indent. Sections, BC Flexi `Mark agreed`, Count as required, L10 attachment
  removal and navigation are unchanged (`c93519e`).
- L18: the Clients list has a sortable, searchable **Policy products** column. It lists every
  product from the client's policies (any status), newest first, case-insensitively deduplicated,
  with a single trailing `Product not set` for policies with no product; clients with no
  policies show `—`. The new `PoliciesRepository.listProductsByClientIds` loads in chunks of 100
  clients and pages of 200, uses the same agent scoping as other lists, and throws rather than
  returning partial results (`8010818`, `18dbc00`).
- L19: Renewals has a **Renewal date** filter (Any date / Month / Date range). Ranges include
  both end dates, either end may be left open, and invalid or reversed bounds show an error and
  no rows. The filter checks only the renewal due date, so Upcoming renewals without a carrier
  notice remain visible. It combines with the existing status chips and search; KPIs, due-date
  sorting and CSV export are unchanged. `ListScreen` gained optional `rowMatches`/`filterBar`
  props that other screens don't use (`9e567de`, `30cbf34`, `af4cc1a`).
- TypeScript passed; lint on the 14 changed files passed with no warnings; the 3 targeted test
  files passed **83/83**. Full-repo lint was not rerun; the known
  `components/inbox/correction-control.tsx:167` error stands.
- Browser checks for L6/L18/L19 (including Agent-login product scoping) are pending; scenarios
  are listed in `TESTING.md`.

### Phase L fourth wave — implementation and verification (2026-11-26)

L2, L9 and L17 are implemented, integrated and pushed (`69c90aa`); **browser acceptance is
pending** (owner). No migration; the next local number stays `0076`.

- L2: Send Renewal Notice from the Renewals list now prefills the client's email (`Renewal`
  gained `clientEmail`). Any composer with an empty recipient and no email on file shows "No
  email on file for … Enter one, or add it to the client record." For the renewal reminder the
  Attachments section opens by default, the Inbox group reads **From Inbox emails** (with a hint to
  link the Pacific Cross message via Record from Inbox first), and a PDF upload files the notice as
  a client document of type `Renewal Notice` and selects it. The upload reuses `PdfUpload` +
  `registerUploadedPdf` through one thin action, `registerEmailAttachmentUploadAction` (real sender
  and client access required). The same upload appears in other composers that use
  `EmailAttachmentChoices`, storing type `Other`. Send semantics are unchanged (`42c1c0c`,
  `7993218`, `c14c988`).
- L9: greyed-out actions now name what is missing, from the same rule that disables them:
  claim step 2 and Application step 1 list each outstanding required document (5 chips, then
  "+N more"; Optional excluded, Count as required included); Application step 2 lists the pending
  medical review; step 5 the premium amount; the Travel payment form uses `BlockedNotice`; claim
  **Change claim type** shows its reason. Helper: `lib/applications/blocked-actions.ts` (`c54b086`).
- L17: mail from exactly `noreply-pacific@pacificcross.ph` shows a **Pacific Cross notice** badge in
  the Inbox list and the Link panel. Suggestions for it add the reason "Pacific Cross notice
  (insurer no-reply)" and replace the unknown-sender warning with "Automated insurer notice —
  confirm the policyholder before linking." Matching still uses policy numbers/CRM references (and
  existing thread/participant evidence); no name matching, nothing linked automatically (`8d430ef`).
- TypeScript passed; lint on the 19 changed files passed after `c14c988` fixed a render-time ref
  write; 4 targeted test files passed **56/56**. Full-repo lint not rerun; the known
  `components/inbox/correction-control.tsx:167` error stands.
- Still open in Phase L: L1 (multi-To/CC; needs migration, live Gmail test and decisions), L4
  (hosted carrier-library load). L3/L8/L14 (Impeccable Live) and L5 were done 2026-12-02. Browser scenarios are in `TESTING.md`.
