-- Rider sign up: licence and CNIC photos (front + back).
-- They go into a PRIVATE bucket: only the rider who uploaded them can see or replace them.
-- Nothing here is public, unlike food photos.

insert into storage.buckets (id, name, public)
values ('rider-docs', 'rider-docs', false)
on conflict (id) do update set public = false;

drop policy if exists "Riders upload their own documents" on storage.objects;
create policy "Riders upload their own documents"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'rider-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Riders see their own documents" on storage.objects;
create policy "Riders see their own documents"
  on storage.objects for select to authenticated
  using (bucket_id = 'rider-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Riders replace their own documents" on storage.objects;
create policy "Riders replace their own documents"
  on storage.objects for update to authenticated
  using (bucket_id = 'rider-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
