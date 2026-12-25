-- ============================================================================
-- STUDENT 360 — Phase 2 Private Storage Bucket for Project Attachments
-- File: supabase/migrations/0004_phase2_storage_projects.sql
--
-- Creates a PRIVATE bucket 'project-assets' where each authenticated student
-- may only access files inside their own UUID folder:
--   project-assets/<auth.uid()>/<project_id>/<filename>
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'project-assets',
  'project-assets',
  false,
  5242880, -- 5 MB max
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'text/plain',
    'text/markdown'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
    'text/plain',
    'text/markdown'
  ];

create policy "project_assets_select_own"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'project-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "project_assets_insert_own"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'project-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "project_assets_update_own"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'project-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'project-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "project_assets_delete_own"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'project-assets'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
