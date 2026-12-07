-- Deploy together with the array-only application during a quiet sending window.
-- No dispatch, hash rewrite, state transition or business effect is performed by this migration.
begin;

-- Profile and backfill the same rows; no scalar writer may race between them.
lock table public.gmail_outbound_messages, public.renewal_email_drafts, public.applications in access exclusive mode;

create function public.email_mailbox_valid(p_address text)
returns boolean language sql immutable security invoker set search_path = '' as $$
  select coalesce(length(p_address) between 3 and 254
    and p_address !~ '[[:cntrl:]]'
    and p_address ~ '^[^\s@<>()\[\]\\,;:"]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$', false);
$$;

create function public.email_recipients_valid(p_to text[], p_cc text[], p_allow_empty boolean default false)
returns boolean language sql immutable security invoker set search_path = '' as $$
  select coalesce(p_to is not null and p_cc is not null
    and (cardinality(p_to) = 0 or (array_ndims(p_to) = 1 and array_lower(p_to, 1) = 1))
    and (cardinality(p_cc) = 0 or (array_ndims(p_cc) = 1 and array_lower(p_cc, 1) = 1))
    and (p_allow_empty or cardinality(p_to) > 0)
    and cardinality(p_to) + cardinality(p_cc) <= 100
    and not exists (select 1 from unnest(p_to || p_cc) a
      where not public.email_mailbox_valid(a) or a is distinct from lower(btrim(a)))
    and cardinality(p_to) + cardinality(p_cc) = (select count(distinct a) from unnest(p_to || p_cc) a), false);
$$;

-- Profile first. Report identifiers only, never mailbox addresses. Malformed historical values
-- must be explicitly corrected by staff; never invent a destination or silently discard one.
do $$
declare invalid_rows text;
begin
  select string_agg(record_id, ', ' order by record_id) into invalid_rows from (
    select 'gmail_outbound_messages:' || id::text as record_id from public.gmail_outbound_messages
      where not public.email_mailbox_valid(recipient_email) or recipient_email <> lower(btrim(recipient_email))
    union all
    select 'renewal_email_drafts:' || id::text from public.renewal_email_drafts
      where recipient_email is not null and btrim(recipient_email) <> ''
        and (not public.email_mailbox_valid(recipient_email) or recipient_email <> lower(btrim(recipient_email)))
    union all
    select 'applications:' || id::text from public.applications
      where wizard_state ? 'emailRecipient' and (
        jsonb_typeof(wizard_state->'emailRecipient') not in ('string','null')
        or (jsonb_typeof(wizard_state->'emailRecipient') = 'string' and btrim(wizard_state->>'emailRecipient') <> ''
          and not public.email_mailbox_valid(wizard_state->>'emailRecipient')))
  ) invalid;
  if invalid_rows is not null then
    raise exception 'email_recipients_backfill_invalid' using detail = invalid_rows,
      hint = 'Correct these historical recipient records explicitly before retrying the migration.';
  end if;
end;
$$;

alter table public.gmail_outbound_messages add column to_recipients text[], add column cc_recipients text[] not null default '{}';
alter table public.renewal_email_drafts add column to_recipients text[] not null default '{}', add column cc_recipients text[] not null default '{}';

-- Suspend only the named timestamp writers. In 0061 the medical-input trigger also advances
-- updated_at unconditionally; its medical predicate does not change for a wizard JSON-only edit.
-- Preserve each trigger's original enabled/replica/always/disabled mode, not just its existence.
do $$
declare outbound_mode "char"; renewal_mode "char"; app_mode "char"; medical_mode "char";
begin
  select tgenabled into strict outbound_mode from pg_catalog.pg_trigger where tgrelid = 'public.gmail_outbound_messages'::regclass and tgname = 'trg_gmail_outbound_messages_updated';
  select tgenabled into strict renewal_mode from pg_catalog.pg_trigger where tgrelid = 'public.renewal_email_drafts'::regclass and tgname = 'trg_renewal_email_drafts_updated';
  select tgenabled into strict app_mode from pg_catalog.pg_trigger where tgrelid = 'public.applications'::regclass and tgname = 'trg_applications_updated';
  select tgenabled into strict medical_mode from pg_catalog.pg_trigger where tgrelid = 'public.applications'::regclass and tgname = 'zz_application_medical_inputs';
  alter table public.gmail_outbound_messages disable trigger trg_gmail_outbound_messages_updated;
  alter table public.renewal_email_drafts disable trigger trg_renewal_email_drafts_updated;
  alter table public.applications disable trigger trg_applications_updated;
  alter table public.applications disable trigger zz_application_medical_inputs;

  update public.gmail_outbound_messages set to_recipients = array[recipient_email];
  update public.renewal_email_drafts set
    to_recipients = case when nullif(btrim(recipient_email), '') is null then '{}'::text[] else array[recipient_email] end,
    recipient_email = nullif(btrim(recipient_email), '');
  update public.applications set wizard_state = (wizard_state - 'emailRecipient') || jsonb_build_object(
    'emailToRecipients', case when nullif(btrim(wizard_state->>'emailRecipient'), '') is null then '[]'::jsonb
      else jsonb_build_array(wizard_state->>'emailRecipient') end,
    'emailCcRecipients', '[]'::jsonb)
    where wizard_state ? 'emailRecipient';

  execute 'alter table public.gmail_outbound_messages ' || case outbound_mode when 'D' then 'disable' when 'R' then 'enable replica' when 'A' then 'enable always' else 'enable' end || ' trigger trg_gmail_outbound_messages_updated';
  execute 'alter table public.renewal_email_drafts ' || case renewal_mode when 'D' then 'disable' when 'R' then 'enable replica' when 'A' then 'enable always' else 'enable' end || ' trigger trg_renewal_email_drafts_updated';
  execute 'alter table public.applications ' || case app_mode when 'D' then 'disable' when 'R' then 'enable replica' when 'A' then 'enable always' else 'enable' end || ' trigger trg_applications_updated';
  execute 'alter table public.applications ' || case medical_mode when 'D' then 'disable' when 'R' then 'enable replica' when 'A' then 'enable always' else 'enable' end || ' trigger zz_application_medical_inputs';
end;
$$;

alter table public.gmail_outbound_messages alter column to_recipients set not null,
  add constraint gmail_outbound_recipients_valid check (public.email_recipients_valid(to_recipients, cc_recipients)),
  add constraint gmail_outbound_primary_recipient check (recipient_email is not distinct from to_recipients[1]);
alter table public.renewal_email_drafts
  add constraint renewal_email_recipients_valid check (public.email_recipients_valid(to_recipients, cc_recipients, true)),
  add constraint renewal_email_primary_recipient check (recipient_email is not distinct from to_recipients[1]);

-- Officer authority stays live in external_contacts and the complete 0061 source predicate.
-- Reply-To is only available from Gmail, not the inbox table: the service overwrites this
-- snapshot from provider headers and re-resolves it before claim. Legacy intents retain primary.
create function public.gmail_outbound_required_to(p_origin jsonb, p_external_contact_id uuid, p_legacy_primary text default null)
returns text language sql stable security invoker set search_path = '' as $$
  select case when p_origin->>'type' in ('submission','proposal_request') then (
      select lower(btrim(e.email)) from public.external_contacts e where e.id = p_external_contact_id)
    when p_origin->>'type' = 'reply' then coalesce(p_origin->>'requiredToRecipient', p_legacy_primary)
    else null end;
$$;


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
  values (intent, communication, p_actor_id, p_actor_id, subject_value, p_input->>'oauthClientId', 'admin@pacificinsuranceph.com',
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

create or replace function public.claim_gmail_outbound_email(p_actor_id uuid, p_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  m public.gmail_outbound_messages%rowtype;
  blocking public.gmail_outbound_messages%rowtype;
  token uuid := gen_random_uuid();
  problem text;
  required_recipient text;
begin
  if not public.gmail_outbound_actor_can_send(p_actor_id) then raise exception 'outbound_forbidden' using errcode = '42501'; end if;
  select * into m from public.gmail_outbound_messages where id = p_id;
  if m.id is null or not public.gmail_inbox_actor_can_read(p_actor_id, m.client_id) then
    raise exception 'outbound_not_found' using errcode = '42501';
  end if;
  perform public.gmail_outbound_lock_source(m.origin);
  select * into m from public.gmail_outbound_messages where id = p_id for update;
  if m.state <> 'prepared' then return jsonb_build_object('claimed', false, 'message', to_jsonb(m)); end if;
  if not public.gmail_outbound_connection_ok(m.google_subject, m.oauth_client_id) then
    update public.gmail_outbound_messages set state = 'failed', error_code = 'gmail_send_auth_required' where id = m.id returning * into m;
    update public.communications set delivery_status = 'failed' where id = m.communication_id;
    return jsonb_build_object('claimed', false, 'message', to_jsonb(m));
  end if;
  required_recipient := public.gmail_outbound_required_to(m.origin, m.external_contact_id, m.recipient_email);
  if not public.email_recipients_valid(m.to_recipients, m.cc_recipients)
    or m.recipient_email is distinct from m.to_recipients[1] then
    problem := 'outbound_invalid';
  elsif m.origin->>'type' in ('submission','proposal_request','reply') and (
    not public.email_mailbox_valid(required_recipient) or required_recipient is distinct from m.to_recipients[1]
    or not (required_recipient = any(m.to_recipients))) then
    problem := 'outbound_required_recipient';
  else
    problem := public.gmail_outbound_source_problem(m.origin, m.client_id, m.target_kind, m.target_id, m.recipient_email,
      m.external_contact_id, m.attachments, p_actor_id, m.id, 'claim');
  end if;
  if problem is not null then
    update public.gmail_outbound_messages set state = 'failed', error_code = 'gmail_send_source_changed' where id = m.id returning * into m;
    update public.communications set delivery_status = 'failed' where id = m.communication_id;
    insert into public.audit_logs(actor_id, action, table_name, record_id, new_value) values (p_actor_id, 'gmail.outbound.failed',
      'gmail_outbound_messages', m.id, jsonb_build_object('communication_id', m.communication_id, 'state', 'failed', 'error_code', m.error_code, 'reason', problem));
    return jsonb_build_object('claimed', false, 'message', to_jsonb(m), 'problem', problem);
  end if;
  begin
    update public.gmail_outbound_messages set state = 'sending', dispatch_token = token, dispatch_started_at = clock_timestamp(), actor_id = p_actor_id
      where id = m.id returning * into m;
  exception when unique_violation then
    select * into blocking from public.gmail_outbound_messages o where o.google_subject = m.google_subject and o.source_key = m.source_key
      and (o.state in ('sending','unknown') or (o.state = 'accepted' and o.effects_applied_at is null)) limit 1;
    return jsonb_build_object('claimed', false, 'message', to_jsonb(m), 'blockedBy', to_jsonb(blocking));
  end;
  update public.communications set delivery_status = 'sending', related_user_id = p_actor_id where id = m.communication_id;
  if m.origin->>'type' = 'renewal_draft' then
    update public.renewal_email_drafts set outbound_message_id = m.id where id = (m.origin->>'id')::uuid;
  end if;
  insert into public.audit_logs(actor_id, action, table_name, record_id, new_value) values (p_actor_id, 'gmail.outbound.sending',
    'gmail_outbound_messages', m.id, jsonb_build_object('communication_id', m.communication_id, 'client_id', m.client_id, 'state', 'sending'));
  return jsonb_build_object('claimed', true, 'dispatchToken', token, 'message', to_jsonb(m));
end;
$$;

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
          coalesce(app.reference_no, 'application') || ' submitted to Pacific Cross (' || contact_email || ') — sent from admin@pacificinsuranceph.com',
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
          coalesce(cl.reference_no, 'claim') || ' submitted to Pacific Cross (' || contact_email || ') — sent from admin@pacificinsuranceph.com',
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

-- Queue uses the current 0071 renewal_email_due_date eligibility, including notice follow-up.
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
          'Draft for staff review. Open the linked draft to review and send it from admin@pacificinsuranceph.com, or dismiss it.') returning id into new_task_id;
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

drop function public.update_renewal_email_draft(uuid,uuid,text,timestamptz,text,text,text);
create function public.update_renewal_email_draft(
  p_draft_id uuid,p_actor_id uuid,p_operation text,p_expected_updated_at timestamptz,
  p_to_recipients text[] default null,p_cc_recipients text[] default null,p_subject text default null,p_body text default null)
returns public.renewal_email_drafts language plpgsql security invoker set search_path = public as $$
declare
  draft public.renewal_email_drafts;
  cycle public.renewals;
begin
  if not exists (select 1 from public.users u where u.id = p_actor_id and u.status = 'Active' and u.role in ('Owner','Admin','Assistant')) then
    raise exception 'Renewal drafts are available to Admin and Staff only.';
  end if;
  select r.* into cycle from public.renewals r join public.renewal_email_drafts d on d.renewal_id = r.id
    where d.id = p_draft_id for update of r;
  if cycle.id is null then raise exception 'Renewal draft not found.'; end if;
  select * into draft from public.renewal_email_drafts d where d.id = p_draft_id for update;
  if p_operation not in ('save','dismiss') then raise exception 'Invalid draft operation.'; end if;
  if draft.status <> 'Draft' then raise exception 'This draft is already sent, logged or dismissed.'; end if;
  if public.renewal_draft_send_in_flight(draft.outbound_message_id) then
    raise exception 'This draft has an email whose sending outcome is still being confirmed. Check its status first.';
  end if;
  if p_expected_updated_at is null or draft.updated_at is distinct from p_expected_updated_at then
    raise exception 'This draft changed. Reload it before saving or dismissing.';
  end if;
  if p_operation = 'dismiss' then
    update public.renewal_email_drafts d set status = 'Dismissed',dismissal_reason = 'Dismissed by staff.'
      where d.id = draft.id returning * into draft;
    update public.tasks t set status = 'Cancelled' where t.id = draft.task_id and t.status in ('Open','In Progress');
    return draft;
  end if;
  if not public.email_recipients_valid(p_to_recipients, p_cc_recipients)
    or nullif(btrim(p_subject),'') is null or nullif(btrim(p_body),'') is null then
    raise exception 'Valid To and CC recipients, subject and body are required. Reload older forms before saving.';
  end if;
  if draft.to_recipients is distinct from p_to_recipients or draft.cc_recipients is distinct from p_cc_recipients
    or draft.edited_subject is distinct from btrim(p_subject) or draft.edited_body is distinct from p_body then
    update public.renewal_email_drafts d set recipient_email = p_to_recipients[1],
      to_recipients = p_to_recipients, cc_recipients = p_cc_recipients,
      edited_subject = btrim(p_subject),edited_body = p_body
      where d.id = draft.id returning * into draft;
  end if;
  return draft;
end;
$$;

drop function public.list_agency_outbound_email(uuid,text,text,timestamptz,timestamptz,integer);
create function public.list_agency_outbound_email(
  p_actor_id uuid,
  p_query text default '',
  p_status text default 'sent',
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_offset integer default 0
)
returns table (
  id uuid, client_id uuid, client_name text, client_reference text, actor_name text,
  to_recipients text[], cc_recipients text[], subject text, target_kind text, target_id uuid, origin_type text,
  effective_state text, occurred_at timestamptz, created_at timestamptz, accepted_at timestamptz,
  attachment_count integer, effects_pending boolean, thread_mismatch boolean
)
language plpgsql stable security invoker set search_path = '' as $$
declare
  v_query text := btrim(coalesce(p_query, ''));
  v_pattern text;
  -- Same strict 120-second boundary as displayedSendState (STALE_SENDING_MS).
  v_stale_before timestamptz := statement_timestamp() - interval '120 seconds';
begin
  if not public.gmail_outbound_actor_can_send(p_actor_id) then
    raise exception 'outbound_forbidden' using errcode = '42501';
  end if;
  if length(v_query) > 200
    or p_status is null or p_status not in ('sent','all','prepared','sending','failed','unknown')
    or p_offset is null or p_offset < 0 or p_offset > 100000
    or (p_from is not null and p_to is not null and p_from >= p_to) then
    raise exception 'outbound_filter_invalid' using errcode = '22023';
  end if;
  v_pattern := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  select o.id, o.client_id,
    nullif(btrim(concat_ws(' ', c.first_name, c.last_name)), ''),
    c.reference_no, u.full_name,
    o.to_recipients, o.cc_recipients, o.subject, o.target_kind, o.target_id, o.origin->>'type',
    s.effective_state,
    coalesce(o.accepted_at, o.dispatch_started_at, o.created_at),
    o.created_at, o.accepted_at,
    jsonb_array_length(o.attachments),
    o.state = 'accepted' and o.effects_applied_at is null,
    o.error_code is not distinct from 'gmail_send_thread_mismatch'
  from public.gmail_outbound_messages o
  cross join lateral (select case when o.state = 'sending' and o.dispatch_started_at < v_stale_before
    then 'unknown' else o.state end as effective_state) s
  left join public.clients c on c.id = o.client_id
  left join public.users u on u.id = o.actor_id
  where public.gmail_inbox_actor_can_read(p_actor_id, o.client_id)
    and (p_status = 'all' or s.effective_state = case p_status when 'sent' then 'accepted' else p_status end)
    and (v_query = '' or exists (select 1 from unnest(o.to_recipients || o.cc_recipients) address where address ilike v_pattern escape '\') or o.subject ilike v_pattern escape '\')
    and (p_from is null or coalesce(o.accepted_at, o.dispatch_started_at, o.created_at) >= p_from)
    and (p_to is null or coalesce(o.accepted_at, o.dispatch_started_at, o.created_at) < p_to)
  order by coalesce(o.accepted_at, o.dispatch_started_at, o.created_at) desc, o.id desc
  limit 51 offset p_offset;
end;
$$;


revoke all on function public.email_mailbox_valid(text), public.email_recipients_valid(text[],text[],boolean),
  public.gmail_outbound_required_to(jsonb,uuid,text), public.prepare_gmail_outbound_email(uuid,jsonb),
  public.claim_gmail_outbound_email(uuid,uuid), public.apply_gmail_outbound_email_effects(uuid),
  public.queue_due_renewal_emails(uuid), public.update_renewal_email_draft(uuid,uuid,text,timestamptz,text[],text[],text,text),
  public.list_agency_outbound_email(uuid,text,text,timestamptz,timestamptz,integer)
  from public, anon, authenticated;
grant execute on function public.email_mailbox_valid(text), public.email_recipients_valid(text[],text[],boolean),
  public.gmail_outbound_required_to(jsonb,uuid,text), public.prepare_gmail_outbound_email(uuid,jsonb),
  public.claim_gmail_outbound_email(uuid,uuid), public.apply_gmail_outbound_email_effects(uuid),
  public.queue_due_renewal_emails(uuid), public.update_renewal_email_draft(uuid,uuid,text,timestamptz,text[],text[],text,text),
  public.list_agency_outbound_email(uuid,text,text,timestamptz,timestamptz,integer)
  to service_role;

commit;
