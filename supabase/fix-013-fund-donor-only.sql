-- Fix 013 (2026-12-01): the ride fund is the donor's to use, and gifts come by JazzCash / Easypaisa.
-- Run once in Supabase → SQL Editor, after fix-012. Safe to run again.
--
-- 1. Only a donor (for a ride from their own food) or the SMS server can put a ride on the
--    fund. A family can't, so nobody can take more from the well than a ride costs.
-- 2. A gift is sent by JazzCash or Easypaisa to Dastarkhawan's account, and the giver types the
--    transaction ID (TID) from their SMS receipt. It counts in the well once checked:
--    Table Editor → ride_fund_gifts → set status to 'confirmed'.

-- ── 1. Donor only ────────────────────────────────────────────────────────────
create or replace function public.check_ride_fund()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.payer = 'fund' and (tg_op = 'INSERT' or old.payer is distinct from 'fund') then
    -- auth.uid() is empty for the SMS server (service role); otherwise it must be the donor.
    if auth.uid() is not null and not exists (
      select 1 from food_posts p where p.id = new.post_id and p.donor_id = auth.uid()
    ) then
      raise exception 'Only the donor can use the ride fund';
    end if;
    if ride_fund_available() < coalesce(new.fare, 0) then
      raise exception 'The ride fund does not have enough money right now';
    end if;
  end if;
  return new;
end $$;

-- Families can no longer move their own ride onto the fund.
drop function if exists public.use_ride_fund(uuid);

-- Food hubs choose between themselves and the donor (the donor can still switch to the fund).
create or replace function public.accept_spot_offer_rider(post uuid, new_payer text, new_fare int)
returns uuid language plpgsql security definer set search_path = public as $$
declare s food_spots; p food_posts; req uuid;
begin
  if new_payer not in ('donor', 'me') then raise exception 'bad payer'; end if;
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

-- ── 2. Gifts by JazzCash / Easypaisa ─────────────────────────────────────────
alter table public.ride_fund_gifts drop constraint if exists ride_fund_gifts_method_check;
alter table public.ride_fund_gifts add constraint ride_fund_gifts_method_check
  check (method in ('pledge', 'jazzcash', 'easypaisa', 'bank', 'cash'));
alter table public.ride_fund_gifts add column if not exists txn_ref text
  check (txn_ref is null or char_length(txn_ref) between 4 and 40);
alter table public.ride_fund_gifts add column if not exists status text not null default 'pending'
  check (status in ('pending', 'confirmed', 'rejected'));
-- The same TID can't be used twice.
create unique index if not exists ride_fund_gifts_txn on public.ride_fund_gifts (method, txn_ref)
  where txn_ref is not null;
-- Gifts saved before this (pledges while testing) stay as they were.
update public.ride_fund_gifts set status = 'confirmed' where method = 'pledge' and status = 'pending';

-- Only checked money counts.
create or replace function public.ride_fund_available()
returns int language sql security definer set search_path = public stable as $$
  select (coalesce((select sum(amount) from ride_fund_gifts where status = 'confirmed'), 0)
        - coalesce((select sum(amount) from ride_fund_payouts), 0)
        - coalesce((select sum(coalesce(c.fare, 0)) from claim_requests c
                    where c.payer = 'fund' and c.mode = 'delivery' and c.status in ('new', 'accepted')), 0))::int;
$$;

drop function if exists public.ride_fund_summary();
create or replace function public.ride_fund_summary()
returns table (available int, given int, paid int, rides int, givers int, pending int)
language sql security definer set search_path = public stable as $$
  select ride_fund_available(),
         coalesce((select sum(amount) from ride_fund_gifts where status = 'confirmed'), 0)::int,
         coalesce((select sum(amount) from ride_fund_payouts), 0)::int,
         (select count(*) from ride_fund_payouts)::int,
         (select count(distinct coalesce(giver_id::text, id::text)) from ride_fund_gifts where status = 'confirmed')::int,
         coalesce((select sum(amount) from ride_fund_gifts where status = 'pending'), 0)::int;
$$;

drop function if exists public.give_to_ride_fund(int, text);
create or replace function public.give_to_ride_fund(gift int, pay_method text, tid text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if pay_method not in ('jazzcash', 'easypaisa') then raise exception 'bad method'; end if;
  insert into ride_fund_gifts (giver_id, amount, method, txn_ref, status)
  values (auth.uid(), gift, pay_method, upper(trim(tid)), 'pending');
end $$;

revoke all on function public.ride_fund_summary(), public.give_to_ride_fund(int, text, text) from public, anon;
grant execute on function public.ride_fund_summary(), public.give_to_ride_fund(int, text, text) to authenticated;
