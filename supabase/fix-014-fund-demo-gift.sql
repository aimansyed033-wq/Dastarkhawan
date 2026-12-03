-- Fix 014 (2026-12-01): ride fund gifts as a simple demo for now.
-- Run once in Supabase → SQL Editor, after fix-013. Safe to run again.
--
-- The user's choice: for now a donor just types an amount and it goes into the fund, with no
-- account number or transaction ID to check. Real JazzCash / Easypaisa comes later
-- (give_to_ride_fund with a TID, from fix-013, stays ready for that).
create or replace function public.give_to_ride_fund_demo(gift int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into ride_fund_gifts (giver_id, amount, method, status)
  values (auth.uid(), gift, 'pledge', 'confirmed');
end $$;

revoke all on function public.give_to_ride_fund_demo(int) from public, anon;
grant execute on function public.give_to_ride_fund_demo(int) to authenticated;
