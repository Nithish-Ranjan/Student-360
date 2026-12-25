-- ============================================================================
-- STUDENT 360 — Phase 2 Refinement Migration: Resume Document Storage
-- File: supabase/migrations/0005_phase2_refinement_resumes.sql
--
-- Non-destructive addition:
--   1. Creates private Storage bucket 'resume-documents' (5 MB, PDF & DOCX)
--      strictly scoped to auth.uid()/<filename>
--   2. Adds nullable source_file_* columns to public.resumes so original
--      uploaded documents remain preserved alongside editable resume versions.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resume-documents',
  'resume-documents',
  false,
  5242880, -- 5 MB max
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ];

do $$
begin
  if not exists (select 1 from pg_policies where policyname = 'resume_docs_select_own' and tablename = 'objects') then
    create policy "resume_docs_select_own"
      on storage.objects for select to authenticated
      using (bucket_id = 'resume-documents' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'resume_docs_insert_own' and tablename = 'objects') then
    create policy "resume_docs_insert_own"
      on storage.objects for insert to authenticated
      with check (bucket_id = 'resume-documents' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
  if not exists (select 1 from pg_policies where policyname = 'resume_docs_delete_own' and tablename = 'objects') then
    create policy "resume_docs_delete_own"
      on storage.objects for delete to authenticated
      using (bucket_id = 'resume-documents' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

alter table public.resumes
  add column if not exists source_file_path text,
  add column if not exists source_file_name text,
  add column if not exists source_file_mime text;
