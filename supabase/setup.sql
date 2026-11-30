-- Dastarkhawan database setup.
-- Run this ONCE in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run again: it drops and recreates the Dastarkhawan tables (all data in them is lost).
-- After it, also run fix-002-riders.sql (rider delivery). fix-001 is already included here.
--
-- Privacy rules built in here:
--  * Everyone signed in can see food posts, but NOT the exact address. The address is only
--    given (by get_post_address) to the donor and to people the donor accepted.
--  * The 4-digit handover code is never readable directly. The receiver gets it with
--    get_request_code; the donor only checks it with complete_handover.
--  * Requests (and phone numbers on SMS requests) are visible only to the donor of that
--    post and to the person who made the request.

drop table if exists public.claim_requests cascade;
drop table if exists public.food_posts cascade;

-- ── Food posts ───────────────────────────────────────────────────────────────
create table public.food_posts (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  donor_name text not null check (char_length(donor_name) between 1 and 80),
  dish text not null check (char_length(dish) between 1 and 80),
  servings int not null check (servings between 1 and 500),
  remaining int not null check (remaining >= 0),
  veg boolean not null default false,
  tags text[] not null default '{}',
  area text not null check (char_length(area) between 1 and 60),
  address text not null check (char_length(address) between 1 and 160),
  lat double precision,
  lng double precision,
  photo_url text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.food_posts enable row level security;

-- Column-level access: the address column is left out of SELECT on purpose.
revoke all on public.food_posts from anon, authenticated;
grant select (id, donor_id, donor_name, dish, servings, remaining, veg, tags, area, lat, lng, photo_url, created_at, expires_at)
  on public.food_posts to authenticated;
grant insert (donor_name, dish, servings, remaining, veg, tags, area, address, lat, lng, photo_url, expires_at)
  on public.food_posts to authenticated;
grant delete on public.food_posts to authenticated;

create policy "Signed-in users can see food posts"
  on public.food_posts for select to authenticated
  using (true);

create policy "Donors post their own food, for at most 6 hours"
  on public.food_posts for insert to authenticated
  with check (
    donor_id = (select auth.uid())
    and remaining = servings
    and expires_at > now()
    and expires_at <= now() + interval '6 hours'
  );

create policy "Donors can delete their own posts"
  on public.food_posts for delete to authenticated
  using (donor_id = (select auth.uid()));

-- ── Requests for food ────────────────────────────────────────────────────────
create table public.claim_requests (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.food_posts (id) on delete cascade,
  requester_id uuid default auth.uid() references auth.users (id) on delete set null,
  -- app = someone using the app, sms = someone with a keypad phone (KHANA by SMS)
  channel text not null check (channel in ('app', 'sms')),
  area text not null check (char_length(area) between 1 and 60),
  servings int not null check (servings between 1 and 15),
  phone text check (phone is null or phone ~ '^\+92[0-9]{10}$'),
  code text not null default lpad((floor(random() * 10000))::int::text, 4, '0'),
  status text not null default 'new' check (status in ('new', 'accepted', 'declined', 'done')),
  sms_sent boolean not null default false,
  sent_by text check (sent_by in ('gateway', 'donor')),
  created_at timestamptz not null default now()
);

create index on public.claim_requests (post_id);
-- One open app request per person per post.
create unique index one_open_request_per_person
  on public.claim_requests (post_id, requester_id)
  where channel = 'app' and status in ('new', 'accepted');

alter table public.claim_requests enable row level security;

-- The code column is left out of SELECT on purpose.
revoke all on public.claim_requests from anon, authenticated;
grant select (id, post_id, requester_id, channel, area, servings, phone, status, sms_sent, sent_by, created_at)
  on public.claim_requests to authenticated;
grant insert (post_id, channel, area, servings, phone) on public.claim_requests to authenticated;

create policy "Requester and donor can see a request"
  on public.claim_requests for select to authenticated
  using (
    requester_id = (select auth.uid())
    or exists (select 1 from public.food_posts p where p.id = post_id and p.donor_id = (select auth.uid()))
  );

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

-- ── Actions (run with extra rights, but each one checks who is calling) ─────
create or replace function public.accept_request(req uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r claim_requests; p food_posts;
begin
  select * into r from claim_requests where id = req for update;
  select * into p from food_posts where id = r.post_id for update;
  if p.donor_id is distinct from auth.uid() then raise exception 'Only the donor can accept'; end if;
  if r.status <> 'new' then raise exception 'Request is not new'; end if;
  if p.remaining < r.servings then raise exception 'Not enough servings left'; end if;
  update claim_requests set status = 'accepted' where id = req;
  update food_posts set remaining = remaining - r.servings where id = p.id;
end $$;

create or replace function public.decline_request(req uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update claim_requests c set status = 'declined'
  from food_posts p
  where c.id = req and p.id = c.post_id and p.donor_id = auth.uid() and c.status = 'new';
end $$;

-- Donor types the code the receiver says. Returns true when it matches.
create or replace function public.complete_handover(req uuid, given_code text)
returns boolean language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  update claim_requests c set status = 'done'
  from food_posts p
  where c.id = req and p.id = c.post_id and p.donor_id = auth.uid()
    and c.status = 'accepted' and c.code = trim(given_code)
  returning true into ok;
  return coalesce(ok, false);
end $$;

create or replace function public.mark_sms_sent(req uuid, by_whom text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if by_whom not in ('gateway', 'donor') then raise exception 'bad sender'; end if;
  update claim_requests c set sms_sent = true, sent_by = by_whom
  from food_posts p
  where c.id = req and p.id = c.post_id and p.donor_id = auth.uid() and c.channel = 'sms';
end $$;

-- The exact address: for the donor, and for people the donor accepted.
create or replace function public.get_post_address(post uuid)
returns text language sql security definer set search_path = public stable as $$
  select p.address from food_posts p
  where p.id = post and (
    p.donor_id = auth.uid()
    or exists (
      select 1 from claim_requests c
      where c.post_id = p.id and c.requester_id = auth.uid() and c.status in ('accepted', 'done')
    )
  );
$$;

-- The handover code: for the person who asked, or (SMS requests only) for the donor
-- who has to text it to someone with no app.
create or replace function public.get_request_code(req uuid)
returns text language sql security definer set search_path = public stable as $$
  select c.code from claim_requests c join food_posts p on p.id = c.post_id
  where c.id = req and (
    c.requester_id = auth.uid()
    or (c.channel = 'sms' and p.donor_id = auth.uid() and c.status in ('accepted', 'done'))
  );
$$;

revoke all on function public.accept_request(uuid), public.decline_request(uuid),
  public.complete_handover(uuid, text), public.mark_sms_sent(uuid, text),
  public.get_post_address(uuid), public.get_request_code(uuid) from public, anon;
grant execute on function public.accept_request(uuid), public.decline_request(uuid),
  public.complete_handover(uuid, text), public.mark_sms_sent(uuid, text),
  public.get_post_address(uuid), public.get_request_code(uuid) to authenticated;

-- ── Food photos ──────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('food-photos', 'food-photos', true)
on conflict (id) do nothing;

drop policy if exists "Users upload photos into their own folder" on storage.objects;
create policy "Users upload photos into their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'food-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
