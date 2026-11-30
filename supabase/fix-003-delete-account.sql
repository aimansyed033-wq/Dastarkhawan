-- fix-003: "Delete account" in Settings.
-- Run once in the Supabase SQL editor (after setup.sql, fix-001 and fix-002).
--
-- A signed-in person deletes their own account. What happens to their data:
--   * their food posts (and the requests on them) are deleted (food_posts → on delete cascade)
--   * requests they made stay for the donor's records, without their id (on delete set null)
--   * deliveries they took as a rider and had not finished go back to "open" for another rider

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  -- Unfinished deliveries: give them back to other riders instead of leaving them stuck.
  update public.claim_requests
    set rider_id = null, rider_name = null, stage = 'open'
    where rider_id = me and status = 'accepted';

  delete from auth.users where id = me;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
