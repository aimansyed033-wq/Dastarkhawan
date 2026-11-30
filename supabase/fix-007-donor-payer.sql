-- Fix 007 (2026-11-27): the donor has a say in paying the rider; food can stay up to 24 hours.
-- Run once in Supabase → SQL Editor, after fix-002 and fix-004. Safe to run again.
--
-- A receiver asking for delivery picks who pays the rider: the donor, half each, or themselves.
-- The donor must not be made to pay: before (or after) accepting, they can say
-- "I won't pay", which makes the receiver pay. Only until a rider is chosen.
-- declined_payer remembers what the donor said no to, so the receiver gets a popup
-- ("The donor declined the shared fare") and the donor sees "You declined the shared fare offer."

alter table public.claim_requests add column if not exists declined_payer text
  check (declined_payer in ('donor', 'split'));
grant select (declined_payer) on public.claim_requests to authenticated;

create or replace function public.set_delivery_payer(req uuid, new_payer text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if new_payer not in ('donor', 'me', 'split') then raise exception 'bad payer'; end if;
  update claim_requests c
  set payer = new_payer,
      declined_payer = case when new_payer = 'me' and c.payer in ('donor', 'split') then c.payer else null end
  from food_posts p
  where c.id = req and p.id = c.post_id and p.donor_id = auth.uid()
    and c.mode = 'delivery' and c.status in ('new', 'accepted')
    and (c.stage is null or c.stage = 'open') and c.rider_id is null;
  if not found then raise exception 'Cannot change who pays now'; end if;
end $$;

revoke all on function public.set_delivery_payer(uuid, text) from public, anon;
grant execute on function public.set_delivery_payer(uuid, text) to authenticated;

-- "Expires in": 2–24 hours, or a time picked on the wheel (up to a day ahead).
drop policy if exists "Donors post their own food, for at most 6 hours" on public.food_posts;
drop policy if exists "Donors post their own food, for at most a day" on public.food_posts;
create policy "Donors post their own food, for at most a day"
  on public.food_posts for insert to authenticated
  with check (
    donor_id = (select auth.uid())
    and remaining = servings
    and expires_at > now()
    and expires_at <= now() + interval '25 hours'
  );
