-- Fix 002 (2026-11-22): real rider delivery (no live tracking yet).
-- Run once in Supabase → SQL Editor, after setup.sql and fix-001. Safe to run again.
--
-- Flow: receiver asks for delivery → donor accepts → the job is open to riders →
-- one rider takes it → collects from donor → arrives → checks the receiver's code.
--
-- Privacy: riders looking for work only see the area and rough distance, never the
-- receiver's exact location or the donor's address. Those are given (by get_job) only
-- to the rider who took the job.

alter table public.claim_requests
  add column if not exists mode text not null default 'pickup' check (mode in ('pickup', 'delivery')),
  add column if not exists fare int check (fare is null or fare between 0 and 5000),
  add column if not exists payer text check (payer is null or payer in ('donor', 'me', 'split')),
  add column if not exists drop_lat double precision,
  add column if not exists drop_lng double precision,
  add column if not exists rider_id uuid references auth.users (id) on delete set null,
  add column if not exists rider_name text check (rider_name is null or char_length(rider_name) between 1 and 80),
  -- open → assigned (rider took it) → picked (rider has the food) → arrived → done (status)
  add column if not exists stage text check (stage is null or stage in ('open', 'assigned', 'picked', 'arrived'));

-- Requester and donor can read the new non-private columns; receivers can set delivery details.
grant select (mode, fare, payer, rider_name, stage) on public.claim_requests to authenticated;
grant insert (mode, fare, payer, drop_lat, drop_lng) on public.claim_requests to authenticated;

-- Accepting a delivery request opens it to riders.
create or replace function public.accept_request(req uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r claim_requests; p food_posts;
begin
  select * into r from claim_requests where id = req for update;
  select * into p from food_posts where id = r.post_id for update;
  if p.donor_id is distinct from auth.uid() then raise exception 'Only the donor can accept'; end if;
  if r.status <> 'new' then raise exception 'Request is not new'; end if;
  if p.remaining < r.servings then raise exception 'Not enough servings left'; end if;
  update claim_requests
    set status = 'accepted', stage = case when r.mode = 'delivery' then 'open' else null end
    where id = req;
  update food_posts set remaining = remaining - r.servings where id = p.id;
end $$;

-- The exact pickup address now also goes to the rider who took a job for this food.
create or replace function public.get_post_address(post uuid)
returns text language sql security definer set search_path = public stable as $$
  select p.address from food_posts p
  where p.id = post and (
    p.donor_id = auth.uid()
    or exists (
      select 1 from claim_requests c
      where c.post_id = p.id and c.status in ('accepted', 'done')
        and (c.requester_id = auth.uid() or c.rider_id = auth.uid())
    )
  );
$$;

-- Jobs waiting for a rider: only safe details (area, rough distance inputs rounded to ~1 km).
create or replace function public.list_open_jobs()
returns table (
  id uuid, dish text, donor_name text, pickup_area text, drop_area text, servings int,
  fare int, payer text, pickup_lat double precision, pickup_lng double precision,
  drop_lat double precision, drop_lng double precision, created_at timestamptz
)
language sql security definer set search_path = public stable as $$
  select c.id, p.dish, p.donor_name, p.area, c.area, c.servings, c.fare, c.payer,
         round(p.lat::numeric, 2)::double precision, round(p.lng::numeric, 2)::double precision,
         round(c.drop_lat::numeric, 2)::double precision, round(c.drop_lng::numeric, 2)::double precision,
         c.created_at
  from claim_requests c join food_posts p on p.id = c.post_id
  where c.mode = 'delivery' and c.status = 'accepted' and c.stage = 'open' and c.rider_id is null
    and p.expires_at > now()
    -- people don't deliver their own request or their own food
    and c.requester_id is distinct from auth.uid() and p.donor_id is distinct from auth.uid()
  order by c.created_at desc
  limit 50;
$$;

-- First rider to take an open job gets it. Returns false if someone else was faster.
create or replace function public.take_job(req uuid, name text)
returns boolean language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  update claim_requests c set rider_id = auth.uid(), rider_name = left(coalesce(nullif(trim(name), ''), 'Rider'), 80), stage = 'assigned'
  from food_posts p
  where c.id = req and p.id = c.post_id and c.mode = 'delivery' and c.status = 'accepted'
    and c.stage = 'open' and c.rider_id is null
    and c.requester_id is distinct from auth.uid() and p.donor_id is distinct from auth.uid()
  returning true into ok;
  return coalesce(ok, false);
end $$;

-- Full job details, only for the rider who took it.
create or replace function public.get_job(req uuid)
returns table (
  id uuid, post_id uuid, dish text, donor_name text, pickup_area text, pickup_address text,
  pickup_lat double precision, pickup_lng double precision, drop_area text,
  drop_lat double precision, drop_lng double precision, servings int, fare int, payer text,
  stage text, status text
)
language sql security definer set search_path = public stable as $$
  select c.id, p.id, p.dish, p.donor_name, p.area, p.address, p.lat, p.lng, c.area,
         c.drop_lat, c.drop_lng, c.servings, c.fare, c.payer, c.stage, c.status
  from claim_requests c join food_posts p on p.id = c.post_id
  where c.id = req and c.rider_id = auth.uid();
$$;

-- The rider moves the job along: picked (has the food) → arrived (at the family).
create or replace function public.set_job_stage(req uuid, new_stage text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if new_stage not in ('picked', 'arrived') then raise exception 'bad stage'; end if;
  update claim_requests set stage = new_stage
  where id = req and rider_id = auth.uid() and status = 'accepted';
end $$;

-- The rider types the code the family says. Returns true when it matches.
create or replace function public.rider_complete(req uuid, given_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  update claim_requests set status = 'done'
  where id = req and rider_id = auth.uid() and status = 'accepted' and code = trim(given_code)
  returning true into ok;
  return coalesce(ok, false);
end $$;

-- The rider can also read requests they are delivering.
drop policy if exists "Rider can see the job they took" on public.claim_requests;
create policy "Rider can see the job they took"
  on public.claim_requests for select to authenticated
  using (rider_id = (select auth.uid()));

revoke all on function public.list_open_jobs(), public.take_job(uuid, text), public.get_job(uuid),
  public.set_job_stage(uuid, text), public.rider_complete(uuid, text) from public, anon;
grant execute on function public.list_open_jobs(), public.take_job(uuid, text), public.get_job(uuid),
  public.set_job_stage(uuid, text), public.rider_complete(uuid, text) to authenticated;
