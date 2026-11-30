-- Fix 005 (2026-11-26): food spots — NGOs, langars, food banks and free-meal places.
-- Run once in Supabase → SQL Editor, after setup.sql and fix-001..004. Safe to run again.
--
-- Flow (like restaurants registering on Foodpanda):
--   1. A food spot signs up with the "Food spot / NGO" side and registers its place.
--   2. A donor with nobody nearby sees the spots on a map and sends a post to one.
--   3. The spot accepts: it gets the whole remaining food as a request (address + code),
--      and the donor confirms the handover with the code, as with any family.

create table if not exists public.food_spots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  address text not null check (char_length(address) between 3 and 160),
  lat double precision,
  lng double precision,
  hours text check (hours is null or char_length(hours) <= 60),
  phone text check (phone is null or phone ~ '^\+92[0-9]{10}$'),
  created_at timestamptz not null default now()
);
alter table public.food_spots enable row level security;
revoke all on public.food_spots from anon, authenticated;
grant select on public.food_spots to authenticated;
grant insert (name, address, lat, lng, hours, phone) on public.food_spots to authenticated;
grant update (name, address, lat, lng, hours, phone) on public.food_spots to authenticated;

drop policy if exists "Everyone signed in can see food spots" on public.food_spots;
create policy "Everyone signed in can see food spots"
  on public.food_spots for select to authenticated using (true);
drop policy if exists "Spots register themselves" on public.food_spots;
create policy "Spots register themselves"
  on public.food_spots for insert to authenticated with check (owner_id = (select auth.uid()));
drop policy if exists "Spots edit their own details" on public.food_spots;
create policy "Spots edit their own details"
  on public.food_spots for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Which spot a post was sent to (null = not sent).
alter table public.food_posts
  add column if not exists spot_id uuid references public.food_spots (id) on delete set null;
grant select (spot_id) on public.food_posts to authenticated;

-- Spots take the whole remaining food, so their requests can be bigger than a family's.
alter table public.claim_requests drop constraint if exists claim_requests_servings_check;
alter table public.claim_requests add constraint claim_requests_servings_check check (servings between 1 and 500);
alter table public.claim_requests drop constraint if exists claim_requests_channel_check;
alter table public.claim_requests add constraint claim_requests_channel_check check (channel in ('app', 'sms', 'spot'));

-- Donor sends one of their posts to a spot (or takes it back with spot = null).
create or replace function public.send_to_spot(post uuid, spot uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update food_posts set spot_id = spot
  where id = post and donor_id = auth.uid() and remaining > 0 and expires_at > now();
  if not found then raise exception 'Post not found'; end if;
end $$;

-- Food sent to the caller's spot that is still waiting for an answer.
create or replace function public.spot_offers()
returns table (
  id uuid, dish text, donor_name text, remaining int, area text, photo_url text, expires_at timestamptz
)
language sql security definer set search_path = public stable as $$
  select p.id, p.dish, p.donor_name, p.remaining, p.area, p.photo_url, p.expires_at
  from food_posts p join food_spots s on s.id = p.spot_id
  where s.owner_id = auth.uid() and p.remaining > 0 and p.expires_at > now()
  order by p.created_at desc;
$$;

-- The spot accepts: one request for everything left, already accepted. Returns the request id.
create or replace function public.accept_spot_offer(post uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare s food_spots; p food_posts; req uuid;
begin
  select * into s from food_spots where owner_id = auth.uid();
  select * into p from food_posts where id = post for update;
  if s.id is null or p.spot_id is distinct from s.id then raise exception 'Not sent to you'; end if;
  if p.remaining < 1 or p.expires_at <= now() then raise exception 'Food is gone'; end if;
  insert into claim_requests (post_id, requester_id, channel, area, servings, status)
  values (p.id, auth.uid(), 'spot', left(s.name, 60), p.remaining, 'accepted')
  returning id into req;
  update food_posts set remaining = 0, spot_id = null where id = p.id;
  return req;
end $$;

-- The spot says no: the post goes back to the donor, to send elsewhere.
create or replace function public.decline_spot_offer(post uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update food_posts p set spot_id = null
  from food_spots s
  where p.id = post and s.id = p.spot_id and s.owner_id = auth.uid();
end $$;

revoke all on function public.send_to_spot(uuid, uuid), public.spot_offers(), public.accept_spot_offer(uuid),
  public.decline_spot_offer(uuid) from public, anon;
grant execute on function public.send_to_spot(uuid, uuid), public.spot_offers(), public.accept_spot_offer(uuid),
  public.decline_spot_offer(uuid) to authenticated;
