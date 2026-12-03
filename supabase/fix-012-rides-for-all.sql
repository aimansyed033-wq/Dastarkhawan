-- Fix 012 (2026-12-01): riders for everyone, a shared ride fund, and push notifications.
-- Run once in Supabase → SQL Editor, after fix-001..011. Safe to run again.
--
-- 1. Ride fund ("the well"): anyone gives money to a shared pool. When nobody can pay a
--    rider (a hungry family, a donor who said no), the ride is paid from the pool.
--    For now a gift is recorded as a pledge; real payment (JazzCash / Easypaisa) comes later.
-- 2. Riders for SMS families: an SMS family can ask for delivery ("1 R"); the fund pays.
-- 3. Riders for Food hubs: a hub can accept food and have a rider bring it.
-- 4. Push notifications: each phone saves its push token; a trigger tells the
--    "push-notify" Edge Function about every change, and it alerts the right people.

-- ── 1. Ride fund ─────────────────────────────────────────────────────────────
alter table public.claim_requests drop constraint if exists claim_requests_payer_check;
alter table public.claim_requests add constraint claim_requests_payer_check
  check (payer is null or payer in ('donor', 'me', 'split', 'fund'));

create table if not exists public.ride_fund_gifts (
  id uuid primary key default gen_random_uuid(),
  giver_id uuid default auth.uid() references auth.users (id) on delete set null,
  giver_name text check (giver_name is null or char_length(giver_name) between 1 and 80),
  amount int not null check (amount between 10 and 100000),
  method text not null default 'pledge' check (method in ('pledge', 'jazzcash', 'easypaisa', 'bank', 'cash')),
  created_at timestamptz not null default now()
);
alter table public.ride_fund_gifts enable row level security;
revoke all on public.ride_fund_gifts from anon, authenticated;

-- One payout per delivered ride that the fund paid for.
create table if not exists public.ride_fund_payouts (
  request_id uuid primary key references public.claim_requests (id) on delete cascade,
  amount int not null check (amount between 0 and 5000),
  created_at timestamptz not null default now()
);
alter table public.ride_fund_payouts enable row level security;
revoke all on public.ride_fund_payouts from anon, authenticated;

-- Money free to promise: given − paid − promised to rides still on the way.
create or replace function public.ride_fund_available()
returns int language sql security definer set search_path = public stable as $$
  select (coalesce((select sum(amount) from ride_fund_gifts), 0)
        - coalesce((select sum(amount) from ride_fund_payouts), 0)
        - coalesce((select sum(coalesce(c.fare, 0)) from claim_requests c
                    where c.payer = 'fund' and c.mode = 'delivery' and c.status in ('new', 'accepted')), 0))::int;
$$;

-- For the "Ride fund" screen: what is in the well and what it has done.
create or replace function public.ride_fund_summary()
returns table (available int, given int, paid int, rides int, givers int)
language sql security definer set search_path = public stable as $$
  select ride_fund_available(),
         coalesce((select sum(amount) from ride_fund_gifts), 0)::int,
         coalesce((select sum(amount) from ride_fund_payouts), 0)::int,
         (select count(*) from ride_fund_payouts)::int,
         (select count(distinct coalesce(giver_id::text, id::text)) from ride_fund_gifts)::int;
$$;

create or replace function public.give_to_ride_fund(gift int, name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into ride_fund_gifts (giver_id, giver_name, amount)
  values (auth.uid(), nullif(left(trim(coalesce(name, '')), 80), ''), gift);
end $$;

-- Nobody can put a ride on the fund unless the money is there (any path: app, SMS, hub).
create or replace function public.check_ride_fund()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.payer = 'fund' and (tg_op = 'INSERT' or old.payer is distinct from 'fund') then
    if ride_fund_available() < coalesce(new.fare, 0) then
      raise exception 'The ride fund does not have enough money right now';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists check_ride_fund on public.claim_requests;
create trigger check_ride_fund before insert or update of payer, fare on public.claim_requests
  for each row execute function public.check_ride_fund();

-- The family (or the donor) moves a delivery onto the fund, e.g. after the donor said no.
create or replace function public.use_ride_fund(req uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update claim_requests c set payer = 'fund', declined_payer = null
  from food_posts p
  where c.id = req and p.id = c.post_id
    and (c.requester_id = auth.uid() or p.donor_id = auth.uid())
    and c.mode = 'delivery' and c.status in ('new', 'accepted')
    and (c.stage is null or c.stage = 'open') and c.rider_id is null;
  if not found then raise exception 'Cannot change who pays now'; end if;
end $$;

-- The donor's own choices now include the fund too.
create or replace function public.set_delivery_payer(req uuid, new_payer text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if new_payer not in ('donor', 'me', 'split', 'fund') then raise exception 'bad payer'; end if;
  update claim_requests c
  set payer = new_payer,
      declined_payer = case when new_payer in ('me', 'fund') and c.payer in ('donor', 'split') then c.payer else null end
  from food_posts p
  where c.id = req and p.id = c.post_id and p.donor_id = auth.uid()
    and c.mode = 'delivery' and c.status in ('new', 'accepted')
    and (c.stage is null or c.stage = 'open') and c.rider_id is null;
  if not found then raise exception 'Cannot change who pays now'; end if;
end $$;

-- Delivered: a ride on the fund is paid out from it.
create or replace function public.rider_complete(req uuid, given_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r claim_requests;
begin
  update claim_requests set status = 'done'
  where id = req and rider_id = auth.uid() and status = 'accepted' and code = trim(given_code)
  returning * into r;
  if r.id is null then return false; end if;
  if r.payer = 'fund' then
    insert into ride_fund_payouts (request_id, amount) values (r.id, coalesce(r.fare, 0))
    on conflict (request_id) do nothing;
  end if;
  return true;
end $$;

-- ── 2. Riders for SMS families ───────────────────────────────────────────────
-- Riders only see a job once they know where to take it (SMS families text "PATA ..." first).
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
    and (c.drop_address is not null or c.drop_lat is not null)
    and p.expires_at > now()
    and c.requester_id is distinct from auth.uid() and p.donor_id is distinct from auth.uid()
  order by c.created_at desc
  limit 50;
$$;

-- The SMS server (service role) writes SMS deliveries and their drop-off address.
grant select, insert, update on public.claim_requests to service_role;
grant select on public.food_spots, public.fare_offers to service_role;
grant select, insert on public.ride_fund_gifts, public.ride_fund_payouts to service_role;

-- ── 3. Riders for Food hubs ──────────────────────────────────────────────────
-- Like accept_spot_offer, but a rider brings the food to the hub. Returns the request id.
create or replace function public.accept_spot_offer_rider(post uuid, new_payer text, new_fare int)
returns uuid language plpgsql security definer set search_path = public as $$
declare s food_spots; p food_posts; req uuid;
begin
  if new_payer not in ('donor', 'me', 'split', 'fund') then raise exception 'bad payer'; end if;
  select * into s from food_spots where owner_id = auth.uid();
  select * into p from food_posts where id = post for update;
  if s.id is null or p.spot_id is distinct from s.id then raise exception 'Not sent to you'; end if;
  if p.remaining < 1 or p.expires_at <= now() then raise exception 'Food is gone'; end if;
  insert into claim_requests (post_id, requester_id, channel, area, servings, status, mode, stage,
                              fare, payer, drop_address, drop_lat, drop_lng)
  values (p.id, auth.uid(), 'spot', left(s.name, 60), p.remaining, 'accepted', 'delivery', 'open',
          greatest(0, least(new_fare, 5000)), new_payer, left(s.address, 160), s.lat, s.lng)
  returning id into req;
  update food_posts set remaining = 0, spot_id = null where id = p.id;
  return req;
end $$;

revoke all on function public.ride_fund_available(), public.ride_fund_summary(), public.give_to_ride_fund(int, text),
  public.use_ride_fund(uuid), public.accept_spot_offer_rider(uuid, text, int) from public, anon;
grant execute on function public.ride_fund_available(), public.ride_fund_summary(), public.give_to_ride_fund(int, text),
  public.use_ride_fund(uuid), public.accept_spot_offer_rider(uuid, text, int) to authenticated;

-- ── 4. Push notifications ────────────────────────────────────────────────────
create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text check (role in ('receiver', 'donor', 'rider', 'spot')),
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
revoke all on public.push_tokens from anon, authenticated;
grant select, insert, update, delete on public.push_tokens to service_role;

-- A phone saves (or moves) its token to whoever is signed in on it now.
create or replace function public.save_push_token(new_token text, new_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new_token !~ '^Expo(nent)?PushToken\[.+\]$' then raise exception 'bad token'; end if;
  insert into push_tokens (token, user_id, role, updated_at)
  values (new_token, auth.uid(), new_role, now())
  on conflict (token) do update set user_id = excluded.user_id, role = excluded.role, updated_at = now();
end $$;
create or replace function public.forget_push_token(old_token text)
returns void language sql security definer set search_path = public as $$
  delete from push_tokens where token = old_token and user_id = auth.uid();
$$;
revoke all on function public.save_push_token(text, text), public.forget_push_token(text) from public, anon;
grant execute on function public.save_push_token(text, text), public.forget_push_token(text) to authenticated;

-- Tell the push-notify function about changes. The shared secret is made here once and kept
-- in a private table, so nothing has to be copied by hand.
create extension if not exists pg_net with schema extensions;
create schema if not exists private;
create table if not exists private.settings (key text primary key, value text not null);
insert into private.settings (key, value)
values ('push_secret', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (key) do nothing;
revoke all on schema private from anon, authenticated;

-- The Edge Function checks the secret it is called with through this (service role only).
create or replace function public.push_secret_ok(given text)
returns boolean language sql security definer set search_path = public, private stable as $$
  select exists (select 1 from private.settings where key = 'push_secret' and value = given);
$$;
revoke all on function public.push_secret_ok(text) from public, anon, authenticated;
grant execute on function public.push_secret_ok(text) to service_role;

create or replace function private.notify_push()
returns trigger language plpgsql security definer set search_path = public, private, extensions as $$
begin
  perform net.http_post(
    url := 'https://qaxpdpgqiigzvpvfxxeo.supabase.co/functions/v1/push-notify',
    body := jsonb_build_object('table', tg_table_name, 'type', tg_op,
                               'record', to_jsonb(new), 'old_record', case when tg_op = 'UPDATE' then to_jsonb(old) end),
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-push-secret', (select value from private.settings where key = 'push_secret'))
  );
  return new;
exception when others then
  return new; -- an alert must never block the real change
end $$;

drop trigger if exists push_on_request on public.claim_requests;
create trigger push_on_request after insert or update on public.claim_requests
  for each row execute function private.notify_push();
drop trigger if exists push_on_offer on public.fare_offers;
create trigger push_on_offer after insert on public.fare_offers
  for each row execute function private.notify_push();
drop trigger if exists push_on_spot on public.food_posts;
create trigger push_on_spot after update of spot_id on public.food_posts
  for each row when (new.spot_id is not null and new.spot_id is distinct from old.spot_id)
  execute function private.notify_push();
