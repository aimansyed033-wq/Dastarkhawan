-- Fix 009 (2026-11-28): let the SMS Edge Functions (service_role) use the tables they need.
-- Run once in Supabase → SQL Editor. Safe to run again.
-- (New Supabase projects don't give service_role access to new tables by default.)

grant select, insert, update, delete on public.sms_inbox to service_role;
grant select, insert, update, delete on public.sms_sessions to service_role;

-- sms-in reads food and saves requests; sms-send reads the request + code and marks it sent.
grant select on public.food_posts to service_role;
grant select, insert, update on public.claim_requests to service_role;
