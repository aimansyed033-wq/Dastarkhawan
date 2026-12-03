-- Auto-accept: the donor's app accepts requests that come from within N km by itself.
-- For that it needs to know how far away each request is, WITHOUT seeing where the family is.
-- The receiver's app sends its position (req_lat / req_lng, which nobody can read back);
-- the database works out the distance to the food and keeps only that (near_km).

alter table public.claim_requests
  add column if not exists req_lat double precision,
  add column if not exists req_lng double precision,
  add column if not exists near_km real;

grant insert (req_lat, req_lng) on public.claim_requests to authenticated;
grant select (near_km) on public.claim_requests to authenticated;

create or replace function private.request_distance()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p food_posts;
  la double precision := coalesce(new.req_lat, new.drop_lat);
  lo double precision := coalesce(new.req_lng, new.drop_lng);
begin
  select * into p from food_posts where id = new.post_id;
  if la is not null and lo is not null and p.lat is not null and p.lng is not null then
    -- Haversine, rounded to 100 m.
    new.near_km := round((6371 * 2 * asin(sqrt(
      power(sin(radians(la - p.lat) / 2), 2) +
      cos(radians(p.lat)) * cos(radians(la)) * power(sin(radians(lo - p.lng) / 2), 2)
    )))::numeric, 1);
  end if;
  -- The exact position isn't kept.
  new.req_lat := null;
  new.req_lng := null;
  return new;
end $$;

drop trigger if exists request_distance on public.claim_requests;
create trigger request_distance
  before insert on public.claim_requests
  for each row execute function private.request_distance();
