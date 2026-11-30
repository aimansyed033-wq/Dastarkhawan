-- Fix 010 (2026-11-28): SMS "KHANA <area>" finds the nearest food, widening up to 25 km.
-- Run once in Supabase → SQL Editor. Safe to run again.
--
-- Area names are looked up on the map (OpenStreetMap / Photon) once and remembered here,
-- so the same name ("samanabad, lahore, pakistan") is never looked up twice.

create table if not exists public.sms_places (
  query text primary key,
  found boolean not null,
  lat double precision,
  lng double precision,
  updated_at timestamptz not null default now()
);

alter table public.sms_places enable row level security;
revoke all on public.sms_places from anon, authenticated;
grant select, insert, update, delete on public.sms_places to service_role;
