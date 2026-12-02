-- Read status follows Gmail both ways (shared mailbox state), replacing 0076's per-user CRM reads.
-- unread: Gmail's UNREAD label as last observed; null until a sync has observed it for older rows.
-- Commits without unread data (older deployed code) stay valid: absent values mean unknown.
drop function public.list_gmail_inbox_read_ids(uuid, uuid[]);
drop function public.mark_gmail_inbox_message_read(uuid, uuid);
drop table public.gmail_inbox_reads;

alter table public.gmail_inbox_messages add column unread boolean;
create index gmail_inbox_messages_unread_unknown_idx on public.gmail_inbox_messages(received_at desc)
  where unread is null;

create or replace function public.commit_gmail_inbox_sync(p_input jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare s public.gmail_inbox_sync%rowtype; m jsonb; attachment jsonb; change jsonb; done boolean; next_history text;
begin
  select * into s from public.gmail_inbox_sync where id = 'agency' for update;
  if s.id is null or s.lease_token is null or s.lease_until is null
    or s.lease_token is distinct from p_input->>'leaseToken' or s.lease_until <= clock_timestamp()
    or s.history_id is distinct from s.lease_history_id or s.page_token is distinct from s.lease_page_token
    or s.recovery_history_id is distinct from s.lease_recovery_history_id then
    raise exception 'inbox_lease_lost' using errcode = '40001';
  end if;
  perform 1 from public.gmail_connections c where c.id = 'agency' and c.status = 'connected'
    and c.google_subject = s.google_subject and c.oauth_client_id = s.oauth_client_id
    and c.granted_scopes @> array['https://www.googleapis.com/auth/gmail.readonly']::text[] for share;
  if not found then raise exception 'inbox_identity_mismatch' using errcode = '22023'; end if;
  done := (p_input->>'complete')::boolean;
  next_history := p_input->>'historyId';
  if done is null or next_history is null or next_history !~ '^[0-9]{1,40}$'
    or next_history::numeric < s.history_id::numeric
    or jsonb_typeof(p_input->'messages') is distinct from 'array' or jsonb_array_length(p_input->'messages') > 100
    or jsonb_typeof(coalesce(p_input->'unreadChanges', '[]'::jsonb)) is distinct from 'array'
    or jsonb_array_length(coalesce(p_input->'unreadChanges', '[]'::jsonb)) > 1000
    or (s.recovery_history_id is not null and
      ((done and next_history is distinct from s.recovery_history_id)
        or (not done and p_input->>'recoveryHistoryId' is distinct from s.recovery_history_id)))
    or (done and (p_input->>'pageToken' is not null or p_input->>'recoveryHistoryId' is not null)) then
    raise exception 'inbox_invalid_checkpoint' using errcode = '22023';
  end if;
  for m in select value from jsonb_array_elements(p_input->'messages') loop
    if (m->>'receivedAt')::timestamptz < s.enabled_at or jsonb_typeof(m->'attachments') is distinct from 'array'
      or jsonb_array_length(m->'attachments') > 250 or coalesce(jsonb_typeof(m->'unread'), 'boolean') <> 'boolean' then
      raise exception 'inbox_invalid_message' using errcode = '22023';
    end if;
    for attachment in select value from jsonb_array_elements(m->'attachments') loop
      if jsonb_typeof(attachment) is distinct from 'object' or attachment->>'partId' is null or length(attachment->>'partId') > 255
        or coalesce(length(attachment->>'fileName'), 0) not between 1 and 1024 or coalesce(length(attachment->>'mimeType'), 0) not between 1 and 255
        or (attachment->>'size') is null or (attachment->>'size')::bigint not between 0 and 9007199254740991
        or length(attachment->>'attachmentId') > 2048 or attachment ? 'data' then
        raise exception 'inbox_invalid_attachment' using errcode = '22023';
      end if;
    end loop;
    if (select count(*) <> count(distinct value->>'partId') from jsonb_array_elements(m->'attachments')) then
      raise exception 'inbox_duplicate_part' using errcode = '22023';
    end if;
    insert into public.gmail_inbox_messages(google_subject, gmail_message_id, gmail_thread_id, rfc_message_id, in_reply_to,
      message_references, from_address, from_name, to_addresses, cc_addresses, subject, body_text, body_truncated,
      received_at, attachments, is_auto_reply, authentication_results, unread)
    values(s.google_subject, m->>'gmailMessageId', m->>'gmailThreadId', m->>'rfcMessageId', m->>'inReplyTo',
      array(select jsonb_array_elements_text(m->'references')), m->>'fromAddress', m->>'fromName',
      array(select jsonb_array_elements_text(m->'toAddresses')), array(select jsonb_array_elements_text(m->'ccAddresses')),
      m->>'subject', m->>'bodyText', (m->>'bodyTruncated')::boolean, (m->>'receivedAt')::timestamptz,
      (select coalesce(jsonb_agg(jsonb_build_object('partId', a->>'partId', 'attachmentId', a->>'attachmentId',
        'fileName', a->>'fileName', 'mimeType', a->>'mimeType', 'size', (a->>'size')::bigint)), '[]'::jsonb)
        from jsonb_array_elements(m->'attachments') a),
      (m->>'isAutoReply')::boolean, m->>'authenticationResults', (m->>'unread')::boolean)
    on conflict(google_subject, gmail_message_id) do nothing;
  end loop;
  -- Gmail's UNREAD label as observed in history (or a backfill read); the latest observation wins.
  for change in select value from jsonb_array_elements(coalesce(p_input->'unreadChanges', '[]'::jsonb)) loop
    if jsonb_typeof(change) is distinct from 'object' or coalesce(change->>'gmailMessageId', '') !~ '^[A-Za-z0-9_-]{1,256}$'
      or jsonb_typeof(change->'unread') is distinct from 'boolean' then
      raise exception 'inbox_invalid_unread_change' using errcode = '22023';
    end if;
    update public.gmail_inbox_messages set unread = (change->>'unread')::boolean
      where google_subject = s.google_subject and gmail_message_id = change->>'gmailMessageId';
  end loop;
  update public.gmail_inbox_sync set
    history_id = case when done then next_history else history_id end,
    page_token = p_input->>'pageToken', recovery_history_id = p_input->>'recoveryHistoryId',
    lease_history_id = case when done then null else history_id end,
    lease_page_token = case when done then null else p_input->>'pageToken' end,
    lease_recovery_history_id = case when done then null else p_input->>'recoveryHistoryId' end,
    lease_token = case when done then null else lease_token end,
    lease_until = case when done then null else clock_timestamp() + interval '90 seconds' end,
    pending = case when done then notification_version <> lease_notification_version else true end,
    last_synced_at = case when done then clock_timestamp() else last_synced_at end, last_error = null
  where id = 'agency' and lease_token = s.lease_token;
end;
$$;

-- Rows whose Gmail read state has not been observed yet, newest first, for bounded backfill during sync.
create function public.list_gmail_inbox_unread_unknown(p_limit integer)
returns setof text language sql stable security invoker set search_path = '' as $$
  select m.gmail_message_id from public.gmail_inbox_messages m
  join public.gmail_inbox_sync s on s.id = 'agency' and s.google_subject = m.google_subject
  where m.unread is null order by m.received_at desc, m.id desc limit least(greatest(coalesce(p_limit, 0), 0), 100);
$$;

-- Opening a message in the CRM marks it read for everyone (one shared mailbox). Returns the Gmail
-- message id only when it was unread or unknown, so the caller removes Gmail's UNREAD label once.
create function public.mark_gmail_inbox_message_read(p_message_id uuid, p_actor_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare m public.gmail_inbox_messages%rowtype;
begin
  select * into m from public.gmail_inbox_messages where id = p_message_id for update;
  if m.id is null or not public.gmail_inbox_actor_can_read(p_actor_id, m.client_id) then
    raise exception 'inbox_unavailable' using errcode = '42501';
  end if;
  if m.unread is false then return null; end if;
  update public.gmail_inbox_messages set unread = false where id = m.id;
  return m.gmail_message_id;
end;
$$;

revoke all on function public.list_gmail_inbox_unread_unknown(integer), public.mark_gmail_inbox_message_read(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.list_gmail_inbox_unread_unknown(integer), public.mark_gmail_inbox_message_read(uuid, uuid)
  to service_role;
