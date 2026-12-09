-- Rollback-only verification of 0080_environment_mailbox.sql. Writes synthetic fixtures inside one
-- transaction and ends with ROLLBACK; never sends mail. Run on the development project (before any
-- Gmail connection or history exists) or an isolated database migrated through 0080:
--   psql "$ISOLATED_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/0080_environment_mailbox.assertions.sql
-- or pass the file text to the development-scoped execute_sql. Any failed assertion raises.
-- Medical, in-flight, lock and source guards are proven unchanged by the body checksums below:
-- each replaced function must equal its 0059/0079 source once the policy expressions are undone.
begin;

do $$
begin
  if to_regclass('public.gmail_mailbox_policy') is null then raise exception 'assert: 0080 is not applied'; end if;
  if exists (select 1 from public.gmail_connections) or exists (select 1 from public.gmail_outbound_messages)
    or exists (select 1 from public.gmail_inbox_notifications) then
    raise exception 'assert: refusing to run where Gmail connection or history exists';
  end if;
end;
$$;

-- Structure, grants and function bodies.
do $$
declare
  src text;
  def text;
  fk record;
  code text;
begin
  if (select count(*) from public.gmail_mailbox_policy) <> 1 then raise exception 'assert: policy must hold one row'; end if;
  if not (select c.relrowsecurity from pg_catalog.pg_class c where c.oid = 'public.gmail_mailbox_policy'::regclass) then
    raise exception 'assert: policy RLS disabled';
  end if;
  if has_table_privilege('anon', 'public.gmail_mailbox_policy', 'select,insert,update,delete')
    or has_table_privilege('authenticated', 'public.gmail_mailbox_policy', 'select,insert,update,delete')
    or exists (select 1 from pg_catalog.pg_class c, aclexplode(c.relacl) a
      where c.oid = 'public.gmail_mailbox_policy'::regclass and a.grantee = 0) then
    raise exception 'assert: policy is reachable by browser roles or PUBLIC';
  end if;
  if not has_table_privilege('service_role', 'public.gmail_mailbox_policy', 'select')
    or not has_table_privilege('service_role', 'public.gmail_mailbox_policy', 'update')
    or has_table_privilege('service_role', 'public.gmail_mailbox_policy', 'insert,delete,truncate,references,trigger') then
    raise exception 'assert: service_role must hold exactly SELECT and UPDATE';
  end if;

  if exists (select 1 from pg_catalog.pg_constraint c
      where c.conrelid in ('public.gmail_connections'::regclass, 'public.gmail_inbox_notifications'::regclass, 'public.gmail_outbound_messages'::regclass)
        and c.contype = 'c' and (strpos(pg_catalog.pg_get_constraintdef(c.oid), 'admin@pacificinsuranceph.com') > 0
          or strpos(pg_catalog.pg_get_constraintdef(c.oid), 'projects/pacific-insurane-ph/subscriptions/pacific-gmail-inbox-push') > 0)) then
    raise exception 'assert: a literal mailbox CHECK remains';
  end if;
  for fk in select * from (values
      ('public.gmail_connections', 'gmail_connections_mailbox_policy_fkey', 'mailbox_email', 'mailbox_email'),
      ('public.gmail_inbox_notifications', 'gmail_inbox_notifications_mailbox_policy_fkey', 'email_address', 'mailbox_email'),
      ('public.gmail_inbox_notifications', 'gmail_inbox_notifications_subscription_policy_fkey', 'subscription', 'push_subscription'),
      ('public.gmail_outbound_messages', 'gmail_outbound_messages_sender_policy_fkey', 'sender_email', 'mailbox_email')
    ) v(table_name, conname, column_name, policy_column) loop
    if not exists (select 1 from pg_catalog.pg_constraint c
        join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
        join pg_catalog.pg_attribute pa on pa.attrelid = c.confrelid and pa.attnum = c.confkey[1]
        where c.conrelid = fk.table_name::regclass and c.conname = fk.conname and c.contype = 'f'
          and c.confrelid = 'public.gmail_mailbox_policy'::regclass and cardinality(c.conkey) = 1
          and a.attname = fk.column_name and pa.attname = fk.policy_column
          and c.confupdtype = 'r' and c.confdeltype = 'r' and c.convalidated) then
      raise exception 'assert: missing restrictive foreign key %', fk.conname;
    end if;
  end loop;
  select pg_catalog.pg_get_constraintdef(c.oid) into def from pg_catalog.pg_constraint c
    where c.conrelid = 'public.gmail_outbound_messages'::regclass and c.conname = 'gmail_outbound_messages_error_code_check';
  foreach code in array array['gmail_send_rejected', 'gmail_send_timeout', 'gmail_send_unknown', 'gmail_send_invalid_response', 'gmail_send_source_changed', 'gmail_send_attachment_unavailable', 'gmail_send_auth_required', 'gmail_send_persistence_unavailable', 'gmail_send_thread_mismatch', 'gmail_send_recipient_not_allowed'] loop
    if def is null or strpos(def, '''' || code || '''') = 0 then raise exception 'assert: error code % not permitted', code; end if;
  end loop;

  select p.prosrc into src from pg_catalog.pg_proc p where p.oid = 'public.gmail_outbound_connection_ok(text,text)'::regprocedure;
  if md5(src) <> 'c8f23a89764a7ea3810aca779eae9e1c' then raise exception 'assert: public.gmail_outbound_connection_ok(text,text) is not the 0080 body'; end if;
  select replace(p.prosrc, $f$(select p.mailbox_email from public.gmail_mailbox_policy p where p.id = 'agency')$f$, $f$'admin@pacificinsuranceph.com'$f$) into src from pg_catalog.pg_proc p where p.oid = 'public.gmail_outbound_connection_ok(text,text)'::regprocedure;
  if md5(src) <> '1aab815b2d249ae627816a5015962f52' then raise exception 'assert: public.gmail_outbound_connection_ok(text,text) differs from 0059 beyond the mailbox policy'; end if;
  select p.prosrc into src from pg_catalog.pg_proc p where p.oid = 'public.prepare_gmail_outbound_email(uuid,jsonb)'::regprocedure;
  if md5(src) <> 'dfd994cc2c9f6392e870ae63761efcf3' then raise exception 'assert: public.prepare_gmail_outbound_email(uuid,jsonb) is not the 0080 body'; end if;
  select replace(p.prosrc, $f$(select p.mailbox_email from public.gmail_mailbox_policy p where p.id = 'agency')$f$, $f$'admin@pacificinsuranceph.com'$f$) into src from pg_catalog.pg_proc p where p.oid = 'public.prepare_gmail_outbound_email(uuid,jsonb)'::regprocedure;
  if md5(src) <> 'a00ef0267e28d257466e5382e3766357' then raise exception 'assert: public.prepare_gmail_outbound_email(uuid,jsonb) differs from 0079 beyond the mailbox policy'; end if;
  select p.prosrc into src from pg_catalog.pg_proc p where p.oid = 'public.apply_gmail_outbound_email_effects(uuid)'::regprocedure;
  if md5(src) <> '43917a7c7a3ebcff51547b24eb7c5d06' then raise exception 'assert: public.apply_gmail_outbound_email_effects(uuid) is not the 0080 body'; end if;
  select replace(p.prosrc, $f$') — sent from ' || m.sender_email,$f$, $f$') — sent from admin@pacificinsuranceph.com',$f$) into src from pg_catalog.pg_proc p where p.oid = 'public.apply_gmail_outbound_email_effects(uuid)'::regprocedure;
  if md5(src) <> '914a681cb54ce9fe61d545d5e98817ff' then raise exception 'assert: public.apply_gmail_outbound_email_effects(uuid) differs from 0079 beyond the mailbox policy'; end if;
  select p.prosrc into src from pg_catalog.pg_proc p where p.oid = 'public.queue_due_renewal_emails(uuid)'::regprocedure;
  if md5(src) <> '7a4185e1c4fc700cc0c2a417a8606eba' then raise exception 'assert: public.queue_due_renewal_emails(uuid) is not the 0080 body'; end if;
  select replace(p.prosrc, $f$send it from ' || (select p.mailbox_email from public.gmail_mailbox_policy p where p.id = 'agency') || ', or dismiss it.'$f$, $f$send it from admin@pacificinsuranceph.com, or dismiss it.'$f$) into src from pg_catalog.pg_proc p where p.oid = 'public.queue_due_renewal_emails(uuid)'::regprocedure;
  if md5(src) <> '830fab031421e4163ffcf8563df28ea8' then raise exception 'assert: public.queue_due_renewal_emails(uuid) differs from 0079 beyond the mailbox policy'; end if;
  select p.prosrc into src from pg_catalog.pg_proc p where p.oid = 'public.prepare_gmail_outbound_email(uuid,jsonb)'::regprocedure;
  if strpos(src, '''<crm.'' || intent::text || ''@pacificinsuranceph.com>''') = 0 then
    raise exception 'assert: RFC Message-ID format changed';
  end if;

  if has_function_privilege('anon', 'public.prepare_gmail_outbound_email(uuid,jsonb)', 'execute')
    or has_function_privilege('authenticated', 'public.gmail_outbound_connection_ok(text,text)', 'execute')
    or has_function_privilege('anon', 'public.apply_gmail_outbound_email_effects(uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.queue_due_renewal_emails(uuid)', 'execute')
    or not has_function_privilege('service_role', 'public.prepare_gmail_outbound_email(uuid,jsonb)', 'execute') then
    raise exception 'assert: outbound function grants changed';
  end if;
end;
$$;

-- Behaviour under a development policy, then under the default production policy.
do $$
declare
  actor constant uuid := '00000000-0000-4000-8000-000000008001';
  client constant uuid := '00000000-0000-4000-8000-000000008002';
  contact constant uuid := '00000000-0000-4000-8000-000000008003';
  dev_mailbox constant text := 'qa-mailbox@example.test';
  prod_mailbox constant text := 'admin@pacificinsuranceph.com';
  prod_subscription constant text := 'projects/pacific-insurane-ph/subscriptions/pacific-gmail-inbox-push';
  oauth_client constant text := 'assert-client.apps.googleusercontent.com';
  base jsonb;
  m public.gmail_outbound_messages%rowtype;
  claimed jsonb;
begin
  insert into auth.users (id, email, aud, role) values (actor, 'qa-assert-owner@example.invalid', 'authenticated', 'authenticated');
  insert into public.users (id, full_name, email, role, status) values (actor, 'QA Assert Owner', 'qa-assert-owner@example.invalid', 'Owner', 'Active');
  insert into public.clients (id, first_name, last_name, email, client_type, lifecycle_stage, status)
    values (client, 'QA Assert', 'Synthetic Client', 'qa-assert-client@example.invalid', 'Individual Client', 'Client', 'Active');
  base := jsonb_build_object('origin', jsonb_build_object('type', 'contact', 'clientId', client), 'clientId', client,
    'targetKind', 'client', 'targetId', client, 'toRecipients', jsonb_build_array('one@example.test', 'two@example.test'),
    'ccRecipients', jsonb_build_array('copy@example.test'), 'googleSubject', 'assert-subject', 'oauthClientId', oauth_client,
    'subject', 'QA assert', 'body', 'Synthetic body.', 'summary', 'QA assert');

  -- Development policy: own mailbox, no push subscription.
  update public.gmail_mailbox_policy set mailbox_email = dev_mailbox, push_subscription = null where id = 'agency';
  begin
    update public.gmail_mailbox_policy set mailbox_email = 'QA-Mailbox@example.test' where id = 'agency';
    raise exception 'assert: non-lowercase policy mailbox accepted';
  exception when check_violation then null;
  end;
  begin
    update public.gmail_mailbox_policy set mailbox_email = 'not-a-mailbox' where id = 'agency';
    raise exception 'assert: invalid policy mailbox accepted';
  exception when check_violation then null;
  end;
  begin
    update public.gmail_mailbox_policy set push_subscription = 'topics/not-a-subscription' where id = 'agency';
    raise exception 'assert: invalid push subscription accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.gmail_mailbox_policy (id, mailbox_email) values ('second', 'second@example.test');
    raise exception 'assert: second policy row accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.gmail_connections (id, mailbox_email, google_subject, oauth_client_id, granted_scopes,
      refresh_token_ciphertext, status, connected_by, connected_at, last_checked_at, revision)
    values ('agency', prod_mailbox, 'assert-subject', oauth_client, array['https://www.googleapis.com/auth/gmail.send'],
      'assert-ciphertext', 'connected', actor, now(), now(), 1);
    raise exception 'assert: development accepted the agency mailbox';
  exception when foreign_key_violation then null;
  end;
  insert into public.gmail_connections (id, mailbox_email, google_subject, oauth_client_id, granted_scopes,
    refresh_token_ciphertext, status, connected_by, connected_at, last_checked_at, revision)
  values ('agency', dev_mailbox, 'assert-subject', oauth_client, array['https://www.googleapis.com/auth/gmail.send'],
    'assert-ciphertext', 'connected', actor, now(), now(), 1);
  if not public.gmail_outbound_connection_ok('assert-subject', oauth_client) then
    raise exception 'assert: development connection rejected';
  end if;
  begin
    insert into public.gmail_inbox_notifications (message_id, history_id, email_address, subscription)
      values ('assert-dev-1', '1', dev_mailbox, prod_subscription);
    raise exception 'assert: development accepted a push notification';
  exception when foreign_key_violation then null;
  end;
  begin
    update public.gmail_mailbox_policy set mailbox_email = 'other@example.test' where id = 'agency';
    raise exception 'assert: referenced policy mailbox changed';
  exception when foreign_key_violation then null;
  end;
  m := public.prepare_gmail_outbound_email(actor, base || jsonb_build_object('id', '00000000-0000-4000-8000-000000008010', 'payloadHash', repeat('d', 64)));
  if m.sender_email <> dev_mailbox then raise exception 'assert: development intent not sent from policy mailbox'; end if;
  delete from public.gmail_outbound_messages where id = m.id;
  delete from public.gmail_connections where id = 'agency';

  -- Default production policy: the exact 0051/0052/0059 identity.
  update public.gmail_mailbox_policy set mailbox_email = prod_mailbox, push_subscription = prod_subscription where id = 'agency';
  insert into public.gmail_connections (id, mailbox_email, google_subject, oauth_client_id, granted_scopes,
    refresh_token_ciphertext, status, connected_by, connected_at, last_checked_at, revision)
  values ('agency', prod_mailbox, 'assert-subject', oauth_client, array['https://www.googleapis.com/auth/gmail.send'],
    'assert-ciphertext', 'connected', actor, now(), now(), 1);
  if not public.gmail_outbound_connection_ok('assert-subject', oauth_client) then
    raise exception 'assert: production policy rejected the agency connection';
  end if;
  perform public.enqueue_gmail_inbox_notification(jsonb_build_object('messageId', 'assert-prod-1', 'historyId', '1',
    'emailAddress', prod_mailbox, 'subscription', prod_subscription));
  if not exists (select 1 from public.gmail_inbox_notifications where message_id = 'assert-prod-1') then
    raise exception 'assert: production notification not stored';
  end if;
  begin
    perform public.enqueue_gmail_inbox_notification(jsonb_build_object('messageId', 'assert-prod-2', 'historyId', '2',
      'emailAddress', prod_mailbox, 'subscription', 'projects/other-project/subscriptions/other-push'));
    raise exception 'assert: foreign subscription accepted';
  exception when foreign_key_violation then null;
  end;
  begin
    update public.gmail_mailbox_policy set push_subscription = null where id = 'agency';
    raise exception 'assert: referenced subscription cleared';
  exception when foreign_key_violation then null;
  end;

  m := public.prepare_gmail_outbound_email(actor, base || jsonb_build_object('id', '00000000-0000-4000-8000-000000008011', 'payloadHash', repeat('a', 64)));
  if m.sender_email <> prod_mailbox or m.to_recipients <> array['one@example.test', 'two@example.test']
    or m.cc_recipients <> array['copy@example.test'] or m.recipient_email <> 'one@example.test'
    or m.rfc_message_id <> '<crm.00000000-0000-4000-8000-000000008011@pacificinsuranceph.com>' then
    raise exception 'assert: production intent changed';
  end if;
  claimed := public.claim_gmail_outbound_email(actor, m.id);
  if (claimed->>'claimed')::boolean is not true then raise exception 'assert: claim refused'; end if;
  m := public.finish_gmail_outbound_email(m.id, (claimed->>'dispatchToken')::uuid,
    jsonb_build_object('state', 'failed', 'errorCode', 'gmail_send_recipient_not_allowed'));
  if m.state <> 'failed' or m.error_code <> 'gmail_send_recipient_not_allowed' then
    raise exception 'assert: allowlist refusal not recorded as failed';
  end if;
  begin
    update public.gmail_outbound_messages set error_code = 'gmail_send_invented' where id = m.id;
    raise exception 'assert: unknown error code accepted';
  exception when check_violation then null;
  end;

  -- A failed intent repeats as the next generation; an in-flight send blocks a second claim.
  m := public.prepare_gmail_outbound_email(actor, base || jsonb_build_object('id', '00000000-0000-4000-8000-000000008012',
    'payloadHash', repeat('a', 64), 'repeatOfId', '00000000-0000-4000-8000-000000008011'));
  if m.generation <> 1 or m.repeat_of <> '00000000-0000-4000-8000-000000008011' or m.sender_email <> prod_mailbox then
    raise exception 'assert: repeat generation changed';
  end if;
  claimed := public.claim_gmail_outbound_email(actor, m.id);
  if (claimed->>'claimed')::boolean is not true then raise exception 'assert: repeat claim refused'; end if;
  m := public.prepare_gmail_outbound_email(actor, base || jsonb_build_object('id', '00000000-0000-4000-8000-000000008013', 'payloadHash', repeat('b', 64)));
  claimed := public.claim_gmail_outbound_email(actor, m.id);
  if (claimed->>'claimed')::boolean or claimed->'blockedBy' is null or claimed->'blockedBy' = 'null'::jsonb then
    raise exception 'assert: in-flight send did not block a second dispatch';
  end if;

  -- Officer-bound origins still require their contact in To.
  insert into public.external_contacts (id, name, organization, role, contact_type, department, email, status)
    values (contact, 'QA Assert Officer', 'Pacific Cross', 'New Business Officer', 'Other', 'New Business', 'officer@example.test', 'Active');
  begin
    perform public.prepare_gmail_outbound_email(actor, base || jsonb_build_object('id', '00000000-0000-4000-8000-000000008014',
      'payloadHash', repeat('c', 64), 'origin', jsonb_build_object('type', 'proposal_request', 'clientId', client), 'externalContactId', contact));
    raise exception 'assert: missing required recipient accepted';
  exception when invalid_parameter_value then
    if sqlerrm <> 'outbound_required_recipient' then raise; end if;
  end;
  m := public.prepare_gmail_outbound_email(actor, base || jsonb_build_object('id', '00000000-0000-4000-8000-000000008015',
    'payloadHash', repeat('c', 64), 'origin', jsonb_build_object('type', 'proposal_request', 'clientId', client),
    'externalContactId', contact, 'toRecipients', jsonb_build_array('one@example.test', 'officer@example.test')));
  if m.to_recipients <> array['officer@example.test', 'one@example.test'] or m.sender_email <> prod_mailbox then
    raise exception 'assert: required recipient ordering changed';
  end if;
end;
$$;

rollback;
