-- Environment-owned Gmail mailbox identity. Development and production share every Gmail table
-- and function, but each database names its own mailbox in one policy row instead of the literal
-- agency address. Production keeps exactly the 0051/0052/0059 values (seeded below); a development
-- database rewrites the row to its controlled test mailbox, with no push subscription, before any
-- Gmail connection or history exists. Foreign keys then make that identity immutable once used.
--
-- Requires 0079 (email_mailbox_valid and the array-backed recipient ledger) and aborts before any
-- DDL without it. Function bodies are the latest 0059/0079 definitions with only the mailbox
-- comparison/insert and the sender text taken from policy; RFC Message-IDs keep their fixed domain
-- because they are identifiers, not the From address. Verify with
-- supabase/tests/0080_environment_mailbox.assertions.sql (rolls back).
begin;

-- Preflight: no DDL above this block. Constraint names come from the catalog, never assumed.
do $$
declare
  missing text[] := '{}';
  required record;
  found_count integer;
  found_name text;
begin
  if to_regclass('public.gmail_connections') is null or to_regclass('public.gmail_inbox_notifications') is null
    or to_regclass('public.gmail_outbound_messages') is null or to_regclass('public.renewal_email_drafts') is null then
    raise exception 'environment_mailbox_requires_0079' using detail = 'Gmail tables from 0051, 0052 and 0059 are missing.';
  end if;
  if to_regclass('public.gmail_mailbox_policy') is not null then
    raise exception 'environment_mailbox_already_applied';
  end if;

  if to_regprocedure('public.email_mailbox_valid(text)') is null then missing := missing || 'public.email_mailbox_valid(text)'::text; end if;
  if to_regprocedure('public.email_recipients_valid(text[],text[],boolean)') is null then
    missing := missing || 'public.email_recipients_valid(text[],text[],boolean)'::text;
  end if;
  for required in select * from (values
      ('gmail_outbound_messages', 'to_recipients'), ('gmail_outbound_messages', 'cc_recipients'),
      ('renewal_email_drafts', 'to_recipients'), ('renewal_email_drafts', 'cc_recipients')) v(table_name, column_name) loop
    if not exists (select 1 from pg_catalog.pg_attribute a
        where a.attrelid = ('public.' || required.table_name)::regclass and a.attname = required.column_name
          and not a.attisdropped and a.attnotnull and a.atttypid = 'text[]'::regtype) then
      missing := missing || (required.table_name || '.' || required.column_name);
    end if;
  end loop;
  if not exists (select 1 from pg_catalog.pg_constraint c
      where c.conrelid = 'public.gmail_outbound_messages'::regclass and c.conname = 'gmail_outbound_recipients_valid') then
    missing := missing || 'gmail_outbound_messages.gmail_outbound_recipients_valid'::text;
  end if;
  if cardinality(missing) > 0 then
    raise exception 'environment_mailbox_requires_0079' using detail = array_to_string(missing, ', '),
      hint = 'Apply 0079_email_recipients.sql (array-backed recipients) before this migration.';
  end if;

  -- Serialize with writers before reading the constraints this migration replaces.
  lock table public.gmail_connections, public.gmail_inbox_notifications, public.gmail_outbound_messages in access exclusive mode;

  for required in select * from (values
      ('gmail_connections', 'mailbox_email', 'environment_mailbox.connection_mailbox', '''admin@pacificinsuranceph.com'''),
      ('gmail_inbox_notifications', 'email_address', 'environment_mailbox.notification_mailbox', '''admin@pacificinsuranceph.com'''),
      ('gmail_inbox_notifications', 'subscription', 'environment_mailbox.notification_subscription', '''projects/pacific-insurane-ph/subscriptions/pacific-gmail-inbox-push'''),
      ('gmail_outbound_messages', 'sender_email', 'environment_mailbox.outbound_sender', '''admin@pacificinsuranceph.com'''),
      ('gmail_outbound_messages', 'error_code', 'environment_mailbox.outbound_error_code', '''gmail_send_thread_mismatch''')
    ) v(table_name, column_name, setting, literal) loop
    select count(*), min(c.conname::text) into found_count, found_name
      from pg_catalog.pg_constraint c
      join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attname = required.column_name
      where c.conrelid = ('public.' || required.table_name)::regclass and c.contype = 'c'
        and c.conkey = array[a.attnum] and strpos(pg_catalog.pg_get_constraintdef(c.oid), required.literal) > 0;
    if found_count <> 1 then
      raise exception 'environment_mailbox_constraint_unexpected'
        using detail = required.table_name || '.' || required.column_name || ' has ' || found_count || ' matching single-column CHECK constraints; expected 1.';
    end if;
    perform pg_catalog.set_config(required.setting, found_name, true);
  end loop;
end;
$$;

-- One row, id 'agency'. Service role may read it and repoint an unused identity; nothing else.
create table public.gmail_mailbox_policy (
  id text primary key default 'agency' check (id = 'agency'),
  mailbox_email text not null unique
    check (public.email_mailbox_valid(mailbox_email) and mailbox_email = lower(btrim(mailbox_email))),
  -- NULL means no push delivery is accepted (development uses manual sync).
  push_subscription text unique
    check (push_subscription ~ '^projects/[a-z][a-z0-9-]{4,28}[a-z0-9]/subscriptions/[A-Za-z][A-Za-z0-9._~+%-]{2,254}$'),
  updated_at timestamptz not null default now()
);
insert into public.gmail_mailbox_policy (id, mailbox_email, push_subscription)
values ('agency', 'admin@pacificinsuranceph.com', 'projects/pacific-insurane-ph/subscriptions/pacific-gmail-inbox-push');
create trigger trg_gmail_mailbox_policy_updated before update on public.gmail_mailbox_policy
  for each row execute function public.set_updated_at();
alter table public.gmail_mailbox_policy enable row level security;
revoke all on table public.gmail_mailbox_policy from public, anon, authenticated, service_role;
grant select, update on table public.gmail_mailbox_policy to service_role;

-- Replace the literal identity checks found above with restrictive references to the policy.
-- Every child row holds the singleton's value, so an index on the referencing columns would not
-- narrow anything; the restrict checks run only when the policy row itself changes.
do $$
begin
  execute format('alter table public.gmail_connections drop constraint %I', current_setting('environment_mailbox.connection_mailbox'));
  execute format('alter table public.gmail_inbox_notifications drop constraint %I, drop constraint %I',
    current_setting('environment_mailbox.notification_mailbox'), current_setting('environment_mailbox.notification_subscription'));
  execute format('alter table public.gmail_outbound_messages drop constraint %I, drop constraint %I',
    current_setting('environment_mailbox.outbound_sender'), current_setting('environment_mailbox.outbound_error_code'));
end;
$$;

alter table public.gmail_connections
  add constraint gmail_connections_mailbox_policy_fkey foreign key (mailbox_email)
    references public.gmail_mailbox_policy (mailbox_email) on update restrict on delete restrict;
alter table public.gmail_inbox_notifications
  add constraint gmail_inbox_notifications_mailbox_policy_fkey foreign key (email_address)
    references public.gmail_mailbox_policy (mailbox_email) on update restrict on delete restrict,
  add constraint gmail_inbox_notifications_subscription_policy_fkey foreign key (subscription)
    references public.gmail_mailbox_policy (push_subscription) on update restrict on delete restrict;
-- The 0059 codes are unchanged; a development dispatch refused by the recipient allowlist is
-- recorded as failed (not sent), never as an unknown outcome.
alter table public.gmail_outbound_messages
  add constraint gmail_outbound_messages_sender_policy_fkey foreign key (sender_email)
    references public.gmail_mailbox_policy (mailbox_email) on update restrict on delete restrict,
  add constraint gmail_outbound_messages_error_code_check check (error_code in ('gmail_send_rejected','gmail_send_timeout','gmail_send_unknown','gmail_send_invalid_response',
    'gmail_send_source_changed','gmail_send_attachment_unavailable','gmail_send_auth_required','gmail_send_persistence_unavailable','gmail_send_thread_mismatch',
    'gmail_send_recipient_not_allowed'));

-- 0059 body; only the mailbox comparison reads the policy.
create or replace function public.gmail_outbound_connection_ok(p_google_subject text, p_oauth_client_id text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from public.gmail_connections c where c.id = 'agency' and c.status = 'connected'
    and c.mailbox_email = (select p.mailbox_email from public.gmail_mailbox_policy p where p.id = 'agency')
    and c.google_subject = p_google_subject and c.oauth_client_id = p_oauth_client_id
    and c.granted_scopes @> array['https://www.googleapis.com/auth/gmail.send']::text[]);
$$;

-- 0079 body; only the stored sender reads the policy.
create or replace function public.prepare_gmail_outbound_email(p_actor_id uuid, p_input jsonb)
returns public.gmail_outbound_messages language plpgsql security invoker set search_path = '' as $$
declare
  existing public.gmail_outbound_messages%rowtype;
  parent public.gmail_outbound_messages%rowtype;
  result public.gmail_outbound_messages%rowtype;
  intent uuid := (p_input->>'id')::uuid;
  origin jsonb := p_input->'origin';
  client uuid := (p_input->>'clientId')::uuid;
  target_kind text := p_input->>'targetKind';
  target uuid := (p_input->>'targetId')::uuid;
  recipient text;
  to_values text[];
  cc_values text[];
  required_recipient text;
  hash text := p_input->>'payloadHash';
  subject_value text := p_input->>'googleSubject';
  next_generation integer := 0;
  repeat_parent uuid := (p_input->>'repeatOfId')::uuid;
  problem text;
  communication uuid;
  asset jsonb;
begin
  if not public.gmail_outbound_actor_can_send(p_actor_id) then raise exception 'outbound_forbidden' using errcode = '42501'; end if;
  if p_input ? 'recipient' or p_input ? 'recipientEmail'
    or jsonb_typeof(p_input->'toRecipients') is distinct from 'array'
    or jsonb_typeof(p_input->'ccRecipients') is distinct from 'array' then
    raise exception 'outbound_recipients_reload_required' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements((p_input->'toRecipients') || (p_input->'ccRecipients')) a where jsonb_typeof(a) <> 'string') then
    raise exception 'outbound_invalid' using errcode = '22023';
  end if;
  to_values := array(select jsonb_array_elements_text(p_input->'toRecipients'));
  cc_values := array(select jsonb_array_elements_text(p_input->'ccRecipients'));
  if not public.email_recipients_valid(to_values, cc_values) then raise exception 'outbound_invalid' using errcode = '22023'; end if;
  required_recipient := public.gmail_outbound_required_to(origin, (p_input->>'externalContactId')::uuid);
  if origin->>'type' in ('submission','proposal_request','reply') then
    if not public.email_mailbox_valid(required_recipient) or required_recipient is distinct from lower(btrim(required_recipient))
      or not (required_recipient = any(to_values)) then
      raise exception 'outbound_required_recipient' using errcode = '22023';
    end if;
    to_values := array[required_recipient] || array(select a from unnest(to_values) a where a <> required_recipient);
  end if;
  recipient := to_values[1];
  if intent is null or origin is null or client is null or hash is null or recipient is null then
    raise exception 'outbound_invalid' using errcode = '22023';
  end if;
  if not public.gmail_outbound_connection_ok(subject_value, p_input->>'oauthClientId') then
    raise exception 'outbound_connection' using errcode = '22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gmail_outbound:intent:' || intent::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gmail_outbound:hash:' || subject_value || ':' || hash, 0));
  select * into existing from public.gmail_outbound_messages where id = intent;
  if existing.id is not null then
    if existing.prepared_by = p_actor_id and existing.payload_hash = hash and existing.google_subject = subject_value
      and existing.repeat_of is not distinct from repeat_parent then
      return existing;
    end if;
    raise exception 'outbound_intent_conflict' using errcode = '22023';
  end if;
  if repeat_parent is null then
    -- Identical content prepared elsewhere: return the canonical latest generation, never a second send.
    select * into existing from public.gmail_outbound_messages
      where google_subject = subject_value and payload_hash = hash order by generation desc limit 1;
    if existing.id is not null then return existing; end if;
  else
    select * into parent from public.gmail_outbound_messages where id = repeat_parent for update;
    if parent.id is null or parent.payload_hash <> hash or parent.google_subject <> subject_value
      or parent.client_id <> client then
      raise exception 'outbound_repeat_invalid' using errcode = '22023';
    end if;
    select * into existing from public.gmail_outbound_messages where repeat_of = parent.id;
    if existing.id is not null then return existing; end if;
    if exists (select 1 from public.gmail_outbound_messages o where o.google_subject = subject_value
      and o.payload_hash = hash and o.generation > parent.generation) then
      raise exception 'outbound_repeat_invalid' using errcode = '22023';
    end if;
    if not (parent.state = 'failed' or (parent.state = 'accepted' and parent.effects_applied_at is not null
      and parent.origin->>'type' in ('contact','billing','submission','reply'))) then
      raise exception 'outbound_repeat_invalid' using errcode = '22023';
    end if;
    next_generation := parent.generation + 1;
  end if;
  if target_kind = 'client' and target is distinct from client then raise exception 'outbound_record_unavailable' using errcode = '22023'; end if;
  problem := public.gmail_outbound_source_problem(origin, client, target_kind, target, recipient,
    (p_input->>'externalContactId')::uuid, coalesce(p_input->'attachments', '[]'::jsonb), p_actor_id, intent, 'prepare');
  if problem is not null then raise exception '%', problem using errcode = '22023'; end if;

  insert into public.communications(client_id, application_id, claim_id, renewal_id, travel_request_id, policy_id,
    direction, channel, subject, summary, notes, related_user_id, external_contact_id, delivery_status)
  values (client,
    case when target_kind = 'application' then target end,
    case when target_kind = 'claim' then target end,
    case when target_kind = 'renewal' then target end,
    case when target_kind = 'travel' then target end,
    case when target_kind = 'policy' then target when target_kind = 'renewal' then (select r.policy_id from public.renewals r where r.id = target) end,
    'Outbound', 'Gmail', p_input->>'subject', p_input->>'summary', p_input->>'body', p_actor_id,
    (p_input->>'externalContactId')::uuid, 'prepared')
  returning id into communication;

  insert into public.gmail_outbound_messages(id, communication_id, prepared_by, actor_id, google_subject, oauth_client_id, sender_email,
    client_id, origin, source_key, recipient_email, to_recipients, cc_recipients, subject, body, template_name, external_contact_id, reply_to_message_id,
    target_kind, target_id, rfc_message_id, in_reply_to, message_references, requested_thread_id, attachments, payload_hash,
    generation, repeat_of)
  values (intent, communication, p_actor_id, p_actor_id, subject_value, p_input->>'oauthClientId', (select p.mailbox_email from public.gmail_mailbox_policy p where p.id = 'agency'),
    client, origin, public.gmail_outbound_source_key(origin, recipient), recipient, to_values, cc_values, p_input->>'subject', p_input->>'body',
    nullif(p_input->>'templateName', ''), (p_input->>'externalContactId')::uuid,
    case when origin->>'type' = 'reply' then (origin->>'messageId')::uuid end,
    target_kind, target, '<crm.' || intent::text || '@pacificinsuranceph.com>', p_input->>'inReplyTo',
    coalesce(array(select jsonb_array_elements_text(p_input->'references')), '{}'), p_input->>'requestedThreadId',
    coalesce(p_input->'attachments', '[]'::jsonb), hash, next_generation, repeat_parent)
  returning * into result;

  for asset in select value from jsonb_array_elements(result.attachments) loop
    if asset#>>'{source,type}' = 'library' then
      insert into public.communication_library_documents(communication_id, document_library_id, document_name_snapshot, version_label_snapshot, file_path_snapshot)
      values (communication, (asset#>>'{source,id}')::uuid, coalesce(asset->>'libraryDocumentName', asset->>'fileName'),
        coalesce(asset->>'libraryVersionLabel', ''), asset->>'storagePath')
      on conflict do nothing;
    end if;
  end loop;
  return result;
end;
$$;

-- 0079 body; activity text names the message's own (policy-bound) sender.
create or replace function public.apply_gmail_outbound_email_effects(p_id uuid)
returns public.gmail_outbound_messages language plpgsql security invoker set search_path = '' as $$
declare
  m public.gmail_outbound_messages%rowtype;
  kind text;
  source uuid;
  meta jsonb := '{}'::jsonb;
  client_before public.clients%rowtype;
  client_after public.clients%rowtype;
  app public.applications%rowtype;
  cl public.claims%rowtype;
  draft public.renewal_email_drafts%rowtype;
  pay record;
  amount text;
  n integer;
  ids jsonb;
  occurred timestamptz;
  manila date;
  detail text;
  contact_email text;
begin
  select * into m from public.gmail_outbound_messages where id = p_id;
  if m.id is null then raise exception 'outbound_not_found' using errcode = '42501'; end if;
  if m.state <> 'accepted' or m.effects_applied_at is not null then return m; end if;
  kind := m.origin->>'type';
  perform public.gmail_outbound_lock_source(m.origin);
  if kind in ('contact','proposal_delivery') then perform 1 from public.clients where id = m.client_id for update; end if;
  if kind in ('submission') and m.origin->>'kind' = 'application' then perform 1 from public.applications where id = (m.origin->>'id')::uuid for update; end if;
  if kind in ('submission') and m.origin->>'kind' = 'claim' then perform 1 from public.claims where id = (m.origin->>'id')::uuid for update; end if;
  select * into m from public.gmail_outbound_messages where id = p_id for update;
  if m.state <> 'accepted' or m.effects_applied_at is not null then return m; end if;
  select c.occurred_at into occurred from public.communications c where c.id = m.communication_id;
  occurred := coalesce(occurred, m.accepted_at);
  manila := (occurred at time zone 'Asia/Manila')::date;

  if kind = 'contact' then
    select * into client_before from public.clients where id = m.client_id;
    if client_before.lifecycle_stage = 'Lead' and client_before.lead_status = 'New' then
      update public.clients set lead_status = 'Attempted' where id = m.client_id returning * into client_after;
      insert into public.activity_timeline(scope_type, scope_id, activity_type, summary, actor_id)
        values ('client', m.client_id, 'lead.status_changed', 'Email sent: New → Attempted', m.actor_id);
      insert into public.audit_logs(actor_id, action, table_name, record_id, previous_value, new_value)
        values (m.actor_id, 'lead_status_updated', 'clients', m.client_id, to_jsonb(client_before), to_jsonb(client_after));
      select string_agg(x, ': ') into detail from (
        select m.template_name as x where m.template_name is not null
        union all
        select a->>'libraryDocumentName' from jsonb_array_elements(m.attachments) a where (a->>'required')::boolean is true) parts;
      meta := jsonb_build_object('advance', jsonb_build_object('clientId', m.client_id,
        'name', concat_ws(' ', client_after.first_name, client_after.last_name), 'referenceNo', client_after.reference_no,
        'currentStage', client_after.lead_stage, 'currentStatus', client_after.lead_status, 'previousStatus', client_before.lead_status,
        'status', 'Attempted', 'label', 'Email sent', 'detail', detail, 'occurredAt', occurred));
    else
      meta := jsonb_build_object('skipped', 'not_first_touch');
    end if;
  elsif kind = 'application_missing' then
    source := (m.origin->>'id')::uuid;
    select * into app from public.applications where id = source;
    select coalesce(jsonb_agg(r.id order by r.sort_order, r.id), '[]'::jsonb), count(*) into ids, n from public.application_requirements r
      where r.application_id = source and r.is_required and r.status in ('Pending','Incomplete');
    insert into public.activity_timeline(scope_type, scope_id, activity_type, summary, actor_id, metadata)
      values ('client', m.client_id, 'application.documents_requested',
        'Requested ' || n || ' missing document' || case when n = 1 then '' else 's' end || ' for ' || coalesce(app.reference_no, 'application'),
        m.actor_id, jsonb_build_object('communication_id', m.communication_id, 'outbound_message_id', m.id));
    insert into public.audit_logs(actor_id, action, table_name, record_id, new_value)
      values (m.actor_id, 'request_missing_documents', 'communications', m.communication_id, jsonb_build_object('application_id', source, 'requirement_ids', ids));
  elsif kind = 'claim_missing' then
    source := (m.origin->>'id')::uuid;
    select * into cl from public.claims where id = source;
    select coalesce(jsonb_agg(r.id order by r.sort_order, r.id), '[]'::jsonb), count(*) into ids, n from public.claim_requirements r
      where r.claim_id = source and r.is_required and r.status in ('Pending','Incomplete');
    insert into public.activity_timeline(scope_type, scope_id, activity_type, summary, actor_id, metadata)
      values ('client', m.client_id, 'claim.documents_requested',
        'Requested ' || n || ' missing document' || case when n = 1 then '' else 's' end || ' for ' || coalesce(cl.reference_no, 'claim'),
        m.actor_id, jsonb_build_object('communication_id', m.communication_id, 'outbound_message_id', m.id));
    insert into public.audit_logs(actor_id, action, table_name, record_id, new_value)
      values (m.actor_id, 'request_missing_documents', 'communications', m.communication_id, jsonb_build_object('claim_id', source, 'requirement_ids', ids));
  elsif kind = 'billing' then
    source := (m.origin->>'id')::uuid;
    select * into app from public.applications where id = source;
    select p.id, p.amount into pay from public.payments p where p.application_id = source order by p.created_at desc, p.id desc limit 1;
    amount := case when pay.amount is null then 'the billed premium'
      else '₱' || regexp_replace(to_char(pay.amount, 'FM999,999,999,990.00'), '\.00$', '') end;
    insert into public.activity_timeline(scope_type, scope_id, activity_type, summary, actor_id, metadata)
      values ('client', m.client_id, 'payment.instruction_sent',
        'Billing (' || amount || ') and payment channels sent for ' || coalesce(app.reference_no, 'application'),
        m.actor_id, jsonb_build_object('communication_id', m.communication_id, 'outbound_message_id', m.id));
    insert into public.audit_logs(actor_id, action, table_name, record_id, new_value)
      values (m.actor_id, 'billing_sent', 'communications', m.communication_id, jsonb_build_object('application_id', source, 'payment_id', pay.id));
  elsif kind = 'submission' then
    source := (m.origin->>'id')::uuid;
    select e.email into contact_email from public.external_contacts e where e.id = m.external_contact_id;
    contact_email := coalesce(m.recipient_email, contact_email);
    if m.origin->>'kind' = 'application' then
      select * into app from public.applications where id = source;
      if app.status not in ('Submitted to Pacific Cross','Awaiting Payment','Approved','Rejected','Declined','Cancelled','Withdrawn') then
        update public.applications set status = 'Submitted to Pacific Cross', date_submitted = coalesce(date_submitted, manila) where id = source;
      else
        update public.applications set date_submitted = coalesce(date_submitted, manila) where id = source and date_submitted is null;
        meta := jsonb_build_object('skipped', 'status_already_advanced');
      end if;
      insert into public.activity_timeline(scope_type, scope_id, activity_type, summary, actor_id, metadata)
        values ('client', m.client_id, 'application.submitted',
          coalesce(app.reference_no, 'application') || ' submitted to Pacific Cross (' || contact_email || ') — sent from ' || m.sender_email,
          m.actor_id, jsonb_build_object('communication_id', m.communication_id, 'outbound_message_id', m.id));
      insert into public.audit_logs(actor_id, action, table_name, record_id, previous_value, new_value)
        values (m.actor_id, 'submit_to_pacific_cross', 'applications', source,
          jsonb_build_object('status', app.status, 'date_submitted', app.date_submitted),
          (select jsonb_build_object('status', a.status, 'date_submitted', a.date_submitted, 'communication_id', m.communication_id,
            'external_contact_id', m.external_contact_id) from public.applications a where a.id = source));
    else
      select * into cl from public.claims where id = source;
      if cl.status in ('Draft','Documents Pending') then
        update public.claims set status = 'Submitted', claim_submitted_date = coalesce(claim_submitted_date, manila) where id = source;
      else
        update public.claims set claim_submitted_date = coalesce(claim_submitted_date, manila) where id = source and claim_submitted_date is null;
        meta := jsonb_build_object('skipped', 'status_already_advanced');
      end if;
      insert into public.activity_timeline(scope_type, scope_id, activity_type, summary, actor_id, metadata)
        values ('client', m.client_id, 'claim.submitted',
          coalesce(cl.reference_no, 'claim') || ' submitted to Pacific Cross (' || contact_email || ') — sent from ' || m.sender_email,
          m.actor_id, jsonb_build_object('communication_id', m.communication_id, 'outbound_message_id', m.id));
      insert into public.audit_logs(actor_id, action, table_name, record_id, previous_value, new_value)
        values (m.actor_id, 'submit_to_pacific_cross', 'claims', source,
          jsonb_build_object('status', cl.status, 'claim_submitted_date', cl.claim_submitted_date),
          (select jsonb_build_object('status', c.status, 'claim_submitted_date', c.claim_submitted_date, 'communication_id', m.communication_id,
            'external_contact_id', m.external_contact_id) from public.claims c where c.id = source));
    end if;
  elsif kind = 'proposal_delivery' then
    select * into client_before from public.clients where id = m.client_id;
    if client_before.lifecycle_stage = 'Lead' and client_before.proposal_status = 'Received' then
      update public.clients set proposal_status = 'Sent', proposal_decision = null where id = m.client_id;
      insert into public.activity_timeline(scope_type, scope_id, activity_type, summary, actor_id, metadata)
        values ('client', m.client_id, 'lead.proposal', 'Proposal sent — ' || coalesce(client_before.product_interest, 'carrier') || ' proposal (Gmail accepted)',
          m.actor_id, jsonb_build_object('communication_id', m.communication_id, 'outbound_message_id', m.id));
      insert into public.audit_logs(actor_id, action, table_name, record_id, previous_value, new_value)
        values (m.actor_id, 'proposal_sent', 'clients', m.client_id, jsonb_build_object('proposal_status', client_before.proposal_status),
          jsonb_build_object('proposal_status', 'Sent', 'communication_id', m.communication_id));
    else
      meta := jsonb_build_object('skipped', 'proposal_status_changed');
    end if;
  elsif kind = 'renewal_draft' then
    select * into draft from public.renewal_email_drafts where id = (m.origin->>'id')::uuid;
    if draft.status = 'Draft' and draft.outbound_message_id = m.id then
      update public.renewal_email_drafts set status = 'Sent', communication_id = m.communication_id,
        recipient_email = m.recipient_email, to_recipients = m.to_recipients, cc_recipients = m.cc_recipients, edited_subject = m.subject, edited_body = m.body where id = draft.id;
      update public.tasks set status = 'Completed', completed_date = manila where id = draft.task_id and status in ('Open','In Progress');
      insert into public.audit_logs(actor_id, action, table_name, record_id, previous_value, new_value)
        values (m.actor_id, 'send', 'renewal_email_drafts', draft.id, jsonb_build_object('status', draft.status),
          jsonb_build_object('status', 'Sent', 'communication_id', m.communication_id, 'outbound_message_id', m.id));
    else
      meta := jsonb_build_object('skipped', 'draft_changed');
    end if;
  end if;
  -- proposal_request and reply have no business mutation: complete explicitly to release the source lock.
  update public.gmail_outbound_messages set effects_applied_at = clock_timestamp(), acceptance_metadata = acceptance_metadata || meta
    where id = m.id returning * into m;
  return m;
end;
$$;

-- 0079 body; only the review task names the policy mailbox.
create or replace function public.queue_due_renewal_emails(p_renewal_id uuid default null)
returns table (draft_id uuid,task_id uuid,renewal_id uuid,rule_key text,outcome text)
language plpgsql security invoker set search_path = public as $$
declare
  cycle_id uuid;
  cycle public.renewals;
  rule public.renewal_email_rules;
  draft public.renewal_email_drafts;
  due date;
  today date := (now() at time zone 'Asia/Manila')::date;
  context jsonb;
  recipient_address text;
  owner_id uuid;
  new_task_id uuid;
begin
  -- Lock in stable order: renewal -> draft (-> outbound). Receipt writes hold the same renewal lock.
  for cycle_id in select r.id from public.renewals r
    where p_renewal_id is null or r.id = p_renewal_id order by r.id loop
    select * into cycle from public.renewals r where r.id = cycle_id for update;
    if cycle.id is null then continue; end if;
    for rule in select er.* from public.renewal_email_rules er order by er.id loop
      due := public.renewal_email_due_date(rule.id,cycle.id);
      select * into draft from public.renewal_email_drafts d
        where d.renewal_id = cycle.id and d.rule_id = rule.id for update;
      if draft.id is not null and (draft.status <> 'Draft' or public.renewal_draft_send_in_flight(draft.outbound_message_id)) then
        return query select draft.id,draft.task_id,cycle.id,rule.rule_key,'unchanged'::text;
        continue;
      end if;
      if due is null then
        if draft.id is not null then
          update public.renewal_email_drafts d set status = 'Dismissed',
            dismissal_reason = 'No longer eligible: check rule, contact, receipt, payment or policy status.' where d.id = draft.id;
          update public.tasks t set status = 'Cancelled' where t.id = draft.task_id and t.status in ('Open','In Progress');
          return query select draft.id,draft.task_id,cycle.id,rule.rule_key,'dismissed'::text;
        end if;
        continue;
      end if;
      if draft.id is null and due > today then continue; end if;
      select jsonb_build_object(
        'first_name',c.first_name,'client_name',concat_ws(' ',c.first_name,c.last_name),
        'product',pr.name,'policy_number',coalesce(nullif(p.policy_number,''),p.reference_no),
        'reference',coalesce(nullif(p.policy_number,''),p.reference_no),
        'renewal_date',to_char(cycle.renewal_due_date,'YYYY-MM-DD'),
        'notice_received_date',to_char(cycle.notice_received_date,'YYYY-MM-DD'),
        'recipient_name',case when rule.recipient = 'carrier' then ec.name else c.first_name end,
        'premium','to be confirmed','agent',coalesce(u.full_name,'Pacific Insurance PH')),
        case when rule.recipient = 'carrier' then ec.email else c.email end,
        u.id
      into context,recipient_address,owner_id
      from public.policies p join public.clients c on c.id = cycle.client_id
      left join public.product_versions pv on pv.id = p.product_version_id
      left join public.products pr on pr.id = coalesce(pv.product_id,p.product_id)
      left join public.external_contacts ec on ec.id = rule.external_contact_id
      left join public.users u on u.id = coalesce(p.assigned_user_id,c.assigned_user_id)
        and u.status = 'Active' and u.role in ('Owner','Admin','Assistant')
      where p.id = cycle.policy_id;
      if draft.id is not null then
        -- Refresh source facts and timing, never overwrite staff-edited copy/recipient or completion.
        if draft.due_date is distinct from due or draft.merge_context is distinct from context then
          update public.renewal_email_drafts d set due_date = due,merge_context = context where d.id = draft.id;
          update public.tasks t set due_date = due where t.id = draft.task_id and t.due_date is distinct from due;
          return query select draft.id,draft.task_id,cycle.id,rule.rule_key,'refreshed'::text;
        else
          return query select draft.id,draft.task_id,cycle.id,rule.rule_key,'unchanged'::text;
        end if;
        continue;
      end if;
      insert into public.tasks (title,task_type,client_id,policy_id,renewal_id,assigned_user_id,due_date,notes)
        values ('Review renewal email — ' || rule.name,'Renewal',cycle.client_id,cycle.policy_id,cycle.id,owner_id,due,
          'Draft for staff review. Open the linked draft to review and send it from ' || (select p.mailbox_email from public.gmail_mailbox_policy p where p.id = 'agency') || ', or dismiss it.') returning id into new_task_id;
      insert into public.renewal_email_drafts (rule_id,renewal_id,task_id,due_date,recipient_email,to_recipients,cc_recipients,external_contact_id,subject,body,merge_context)
        select rule.id,cycle.id,new_task_id,due,nullif(lower(btrim(recipient_address)),''),
          case when nullif(btrim(recipient_address),'') is null then '{}'::text[] else array[lower(btrim(recipient_address))] end,
          '{}'::text[],rule.external_contact_id,
          coalesce(et.subject,''),coalesce(et.body,''),context from public.email_templates et where et.id = rule.template_id
        returning * into draft;
      return query select draft.id,new_task_id,cycle.id,rule.rule_key,'queued'::text;
    end loop;
  end loop;
end;
$$;

revoke all on function public.gmail_outbound_connection_ok(text,text), public.prepare_gmail_outbound_email(uuid,jsonb),
  public.apply_gmail_outbound_email_effects(uuid), public.queue_due_renewal_emails(uuid)
  from public, anon, authenticated;
grant execute on function public.gmail_outbound_connection_ok(text,text), public.prepare_gmail_outbound_email(uuid,jsonb),
  public.apply_gmail_outbound_email_effects(uuid), public.queue_due_renewal_emails(uuid)
  to service_role;

commit;
