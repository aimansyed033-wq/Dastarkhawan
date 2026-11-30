-- Fix 004 (2026-11-26): riders see full addresses, and can offer their own fare (inDrive style).
-- Run once in Supabase → SQL Editor, after setup.sql and fix-001..003. Safe to run again.
--
-- 1. The receiver writes a drop-off address when asking for delivery (drop_address).
-- 2. Riders browsing jobs see the full pickup and drop-off addresses and exact points, so they
--    can judge the distance themselves (decided 2026-11-26: a colony name alone is not enough).
-- 3. A rider either takes the job at the offered fare (take_job), or offers another fare
--    (offer_fare). The receiver or the donor accepts one offer (accept_offer); that rider gets it.

alter table public.claim_requests
  add column if not exists drop_address text check (drop_address is null or char_length(drop_address) between 1 and 160);
grant insert (drop_address) on public.claim_requests to authenticated;

drop function if exists public.list_open_jobs();
create or replace function public.list_open_jobs()
returns table (
  id uuid, dish text, donor_name text, pickup_area text, drop_area text, servings int,
  fare int, payer text, pickup_lat double precision, pickup_lng double precision,
  drop_lat double precision, drop_lng double precision, created_at timestamptz,
  pickup_address text, drop_address text
)
language sql security definer set search_path = public stable as $$
  select c.id, p.dish, p.donor_name, p.area, c.area, c.servings, c.fare, c.payer,
         p.lat, p.lng, c.drop_lat, c.drop_lng, c.created_at, p.address, c.drop_address
  from claim_requests c join food_posts p on p.id = c.post_id
  where c.mode = 'delivery' and c.status = 'accepted' and c.stage = 'open' and c.rider_id is null
    and p.expires_at > now()
    and c.requester_id is distinct from auth.uid() and p.donor_id is distinct from auth.uid()
  order by c.created_at desc
  limit 50;
$$;

drop function if exists public.get_job(uuid);
create or replace function public.get_job(req uuid)
returns table (
  id uuid, post_id uuid, dish text, donor_name text, pickup_area text, pickup_address text,
  pickup_lat double precision, pickup_lng double precision, drop_area text,
  drop_lat double precision, drop_lng double precision, servings int, fare int, payer text,
  stage text, status text, drop_address text
)
language sql security definer set search_path = public stable as $$
  select c.id, p.id, p.dish, p.donor_name, p.area, p.address, p.lat, p.lng, c.area,
         c.drop_lat, c.drop_lng, c.servings, c.fare, c.payer, c.stage, c.status, c.drop_address
  from claim_requests c join food_posts p on p.id = c.post_id
  where c.id = req and c.rider_id = auth.uid();
$$;

-- ── Fare offers from riders ──────────────────────────────────────────────────
create table if not exists public.fare_offers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.claim_requests (id) on delete cascade,
  rider_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rider_name text not null check (char_length(rider_name) between 1 and 80),
  fare int not null check (fare between 0 and 5000),
  status text not null default 'new' check (status in ('new', 'accepted', 'declined')),
  created_at timestamptz not null default now()
);
create unique index if not exists one_offer_per_rider on public.fare_offers (request_id, rider_id);
alter table public.fare_offers enable row level security;
revoke all on public.fare_offers from anon, authenticated;
grant select on public.fare_offers to authenticated;

drop policy if exists "Rider, receiver and donor can see offers" on public.fare_offers;
create policy "Rider, receiver and donor can see offers"
  on public.fare_offers for select to authenticated
  using (
    rider_id = (select auth.uid())
    or exists (
      select 1 from public.claim_requests c join public.food_posts p on p.id = c.post_id
      where c.id = request_id and (c.requester_id = (select auth.uid()) or p.donor_id = (select auth.uid()))
    )
  );

-- A rider offers their own fare for an open job (again = changes their offer).
create or replace function public.offer_fare(req uuid, new_fare int, name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from claim_requests c join food_posts p on p.id = c.post_id
    where c.id = req and c.mode = 'delivery' and c.status = 'accepted' and c.stage = 'open'
      and c.rider_id is null and c.requester_id is distinct from auth.uid()
      and p.donor_id is distinct from auth.uid()
  ) then raise exception 'Job is not open'; end if;
  insert into fare_offers (request_id, rider_name, fare)
  values (req, left(coalesce(nullif(trim(name), ''), 'Rider'), 80), new_fare)
  on conflict (request_id, rider_id) do update set fare = excluded.fare, status = 'new', created_at = now();
end $$;

-- The receiver or the donor accepts one offer: that rider gets the job at that fare.
create or replace function public.accept_offer(offer uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare o fare_offers; ok boolean;
begin
  select * into o from fare_offers where id = offer for update;
  if o.id is null or o.status <> 'new' then return false; end if;
  update claim_requests c set rider_id = o.rider_id, rider_name = o.rider_name, fare = o.fare, stage = 'assigned'
  from food_posts p
  where c.id = o.request_id and p.id = c.post_id and c.stage = 'open' and c.rider_id is null
    and (c.requester_id = auth.uid() or p.donor_id = auth.uid())
  returning true into ok;
  if coalesce(ok, false) then
    update fare_offers set status = case when id = offer then 'accepted' else 'declined' end
    where request_id = o.request_id;
  end if;
  return coalesce(ok, false);
end $$;

create or replace function public.decline_offer(offer uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update fare_offers f set status = 'declined'
  from claim_requests c join food_posts p on p.id = c.post_id
  where f.id = offer and c.id = f.request_id
    and (c.requester_id = auth.uid() or p.donor_id = auth.uid());
end $$;

revoke all on function public.list_open_jobs(), public.get_job(uuid), public.offer_fare(uuid, int, text),
  public.accept_offer(uuid), public.decline_offer(uuid) from public, anon;
grant execute on function public.list_open_jobs(), public.get_job(uuid), public.offer_fare(uuid, int, text),
  public.accept_offer(uuid), public.decline_offer(uuid) to authenticated;
