-- Fix 001 (2026-11-22): the "ask for food" rule compared against the post's total servings
-- instead of the servings being asked for, so a second request was refused once some food
-- had been given. Already included in setup.sql; run this only on a database set up before.
drop policy if exists "Anyone signed in can ask for food that is still available" on public.claim_requests;
create policy "Anyone signed in can ask for food that is still available"
  on public.claim_requests for insert to authenticated
  with check (
    requester_id = (select auth.uid())
    and exists (
      -- Columns are qualified: food_posts also has "servings", which would win otherwise.
      select 1 from public.food_posts p
      where p.id = claim_requests.post_id and p.expires_at > now() and p.remaining >= claim_requests.servings
    )
  );

-- Remove the test post left behind by the automated check on 2026-11-22.
delete from public.food_posts where dish = 'TEST Daal';
