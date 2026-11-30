-- Fix 008 (2026-11-27): real SMS through an Android phone used as the SMS gateway.
-- Run once in Supabase → SQL Editor, after setup.sql. Safe to run again.
--
-- The two Edge Functions (supabase/functions/sms-in and sms-send) use these tables with the
-- server's secret key. Nobody using the app can read them: they hold phone numbers.

-- Every SMS that came in. The id is the gateway's own id, so a retried webhook is ignored.
create table if not exists public.sms_inbox (
  id text primary key,
  sender text not null,
  body text not null,
  received_at timestamptz not null default now()
);
create index if not exists sms_inbox_sender on public.sms_inbox (sender, received_at);

-- The last food list sent to a phone, so a reply like "1" knows which food it means.
create table if not exists public.sms_sessions (
  phone text primary key,
  area text not null,
  post_ids uuid[] not null,
  updated_at timestamptz not null default now()
);

alter table public.sms_inbox enable row level security;
alter table public.sms_sessions enable row level security;
revoke all on public.sms_inbox from anon, authenticated;
revoke all on public.sms_sessions from anon, authenticated;
-- No policies on purpose: only the Edge Functions (secret key) touch these tables.

-- The Edge Functions use service_role; new projects don't grant it access by default (see fix-009).
grant select, insert, update, delete on public.sms_inbox to service_role;
grant select, insert, update, delete on public.sms_sessions to service_role;
grant select on public.food_posts to service_role;
grant select, insert, update on public.claim_requests to service_role;
