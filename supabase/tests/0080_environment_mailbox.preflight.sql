-- Proves 0080 aborts before any DDL when 0079 is absent. Use an isolated, disposable database
-- migrated through 0078 only (never production or the shared development project):
--   psql "$ISOLATED_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0080_environment_mailbox.sql 2>&1 \
--     | grep -q environment_mailbox_requires_0079   # the migration must fail with this exact error
--   psql "$ISOLATED_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/0080_environment_mailbox.preflight.sql
-- Read-only; raises if anything from 0080 survived the failed attempt.
do $$
declare
  remaining integer;
begin
  if to_regprocedure('public.email_mailbox_valid(text)') is not null then
    raise exception 'assert: run against a database without 0079';
  end if;
  if to_regclass('public.gmail_mailbox_policy') is not null then raise exception 'assert: policy table survived the failed preflight'; end if;
  if exists (select 1 from pg_catalog.pg_constraint c where c.conname in ('gmail_connections_mailbox_policy_fkey',
      'gmail_inbox_notifications_mailbox_policy_fkey', 'gmail_inbox_notifications_subscription_policy_fkey',
      'gmail_outbound_messages_sender_policy_fkey')) then
    raise exception 'assert: policy foreign keys survived the failed preflight';
  end if;
  select count(*) into remaining from pg_catalog.pg_constraint c
    where c.conrelid in ('public.gmail_connections'::regclass, 'public.gmail_inbox_notifications'::regclass, 'public.gmail_outbound_messages'::regclass)
      and c.contype = 'c' and (strpos(pg_catalog.pg_get_constraintdef(c.oid), '''admin@pacificinsuranceph.com''') > 0
        or strpos(pg_catalog.pg_get_constraintdef(c.oid), '''projects/pacific-insurane-ph/subscriptions/pacific-gmail-inbox-push''') > 0);
  if remaining <> 4 then raise exception 'assert: expected the 4 original literal checks, found %', remaining; end if;
  if strpos((select p.prosrc from pg_catalog.pg_proc p where p.oid = 'public.gmail_outbound_connection_ok(text,text)'::regprocedure),
      '''admin@pacificinsuranceph.com''') = 0 then
    raise exception 'assert: gmail_outbound_connection_ok was replaced';
  end if;
  if exists (select 1 from pg_catalog.pg_constraint c where c.conrelid = 'public.gmail_outbound_messages'::regclass
      and c.contype = 'c' and strpos(pg_catalog.pg_get_constraintdef(c.oid), 'gmail_send_recipient_not_allowed') > 0) then
    raise exception 'assert: error code constraint was replaced';
  end if;
end;
$$;
