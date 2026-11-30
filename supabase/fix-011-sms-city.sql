-- Fix 011 (2026-11-28): remember each SMS phone's city, and forget failed map lookups.
-- Run once in Supabase → SQL Editor, after fix-010. Safe to run again.
--
-- "Samanabad" exists in Lahore and in Multan. Someone who once writes "Samanabad Multan"
-- is searched in Multan from then on; until then their city is Lahore (SMS_DEFAULT_CITY).

create table if not exists public.sms_users (
  phone text primary key,
  city text not null,
  updated_at timestamptz not null default now()
);

alter table public.sms_users enable row level security;
revoke all on public.sms_users from anon, authenticated;
grant select, insert, update, delete on public.sms_users to service_role;

-- Earlier code also remembered "not found" when the map service was only busy; try those again.
delete from public.sms_places where found = false;
