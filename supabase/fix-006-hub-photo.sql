-- Fix 006 (2026-11-26): a photo for each Food hub (shown like a profile picture).
-- Run once in Supabase → SQL Editor, after fix-005. Safe to run again.

alter table public.food_spots add column if not exists photo_url text;
grant insert (photo_url), update (photo_url) on public.food_spots to authenticated;
