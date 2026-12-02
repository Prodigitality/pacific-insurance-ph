-- Per-user read state for Inbox correspondence: a row means that staff member has opened the
-- message in the CRM. Gmail's own UNREAD label is not imported, and reading never changes Gmail.
create table public.gmail_inbox_reads (
  message_id uuid not null references public.gmail_inbox_messages(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  read_at timestamptz not null default clock_timestamp(),
  primary key (message_id, user_id)
);
create index gmail_inbox_reads_user_idx on public.gmail_inbox_reads(user_id, message_id);

alter table public.gmail_inbox_reads enable row level security;
revoke all on table public.gmail_inbox_reads from public, anon, authenticated;
grant select, insert on table public.gmail_inbox_reads to service_role;

-- Which of the given messages this actor has opened; only messages they can currently read count.
create function public.list_gmail_inbox_read_ids(p_actor_id uuid, p_message_ids uuid[])
returns setof uuid language sql stable security invoker set search_path = '' as $$
  select r.message_id from public.gmail_inbox_reads r
  join public.gmail_inbox_messages m on m.id = r.message_id
  where r.user_id = p_actor_id and r.message_id = any(p_message_ids)
    and public.gmail_inbox_actor_can_read(p_actor_id, m.client_id);
$$;

-- Opening a message marks it read for that actor only; repeat opens keep the first read time.
create function public.mark_gmail_inbox_message_read(p_message_id uuid, p_actor_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare m_client uuid;
begin
  select client_id into m_client from public.gmail_inbox_messages where id = p_message_id;
  if not found or not public.gmail_inbox_actor_can_read(p_actor_id, m_client) then
    raise exception 'inbox_unavailable' using errcode = '42501';
  end if;
  insert into public.gmail_inbox_reads(message_id, user_id) values (p_message_id, p_actor_id)
    on conflict (message_id, user_id) do nothing;
end;
$$;

revoke all on function public.list_gmail_inbox_read_ids(uuid, uuid[]), public.mark_gmail_inbox_message_read(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.list_gmail_inbox_read_ids(uuid, uuid[]), public.mark_gmail_inbox_message_read(uuid, uuid)
  to service_role;
