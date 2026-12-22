-- ============================================================
-- 0003 — Vision board image storage
-- Private bucket "vision-board". Files are stored as
-- "<user_id>/<file>" and users can only touch their own folder.
-- Supabase only (uses the storage schema). Safe to run twice.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vision-board',
  'vision-board',
  false,
  10485760, -- 10 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
)
on conflict (id) do nothing;

drop policy if exists "Users can view their own vision images" on storage.objects;
create policy "Users can view their own vision images"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can upload their own vision images" on storage.objects;
create policy "Users can upload their own vision images"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can update their own vision images" on storage.objects;
create policy "Users can update their own vision images"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete their own vision images" on storage.objects;
create policy "Users can delete their own vision images"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'vision-board'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
