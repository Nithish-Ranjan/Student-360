-- ============================================================================
-- STUDENT 360 — Phase 2 Final Refinement Migration
-- File: supabase/migrations/0006_phase2_refinement_complete.sql
--
-- Non-destructive extension of Phase 1 & Phase 2 tables.
-- Preserves all existing student data and RLS policies.
--
-- Includes:
--   1. Private Storage bucket 'resume-documents' (5 MB, PDF & DOCX)
--   2. Resume source file preservation & SHA-256 duplicate-prevention hash
--   3. Enhanced AI analyzer columns + input_hash caching (token optimization)
--   4. Rich Portfolio Builder section visibility, ordering & verified resume sync
--   5. Upgraded public.get_public_portfolio(p_slug) RPC
-- ============================================================================

-- 1. Ensure private 'resume-documents' storage bucket exists
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resume-documents',
  'resume-documents',
  false,
  5242880,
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

-- 2. Resume source document preservation & duplicate-upload hash
alter table public.resumes
  add column if not exists source_file_path text,
  add column if not exists source_file_name text,
  add column if not exists source_file_mime text,
  add column if not exists source_file_hash text,
  add column if not exists extraction_status text not null default 'manual' check (
    extraction_status in ('manual', 'extracted', 'reviewed')
  );

create index if not exists idx_resumes_user_hash
  on public.resumes (user_id, source_file_hash)
  where source_file_hash is not null;

-- 3. Analyzer enhancements + input_hash caching (prevents repeated Gemini calls)
alter table public.resume_analyses
  add column if not exists weaknesses text[] not null default '{}'::text[],
  add column if not exists formatting_feedback text,
  add column if not exists content_feedback text,
  add column if not exists input_hash text;

create index if not exists idx_resume_analyses_hash
  on public.resume_analyses (user_id, resume_id, input_hash)
  where input_hash is not null;

alter table public.job_matches
  add column if not exists qualification_match text,
  add column if not exists improvement_areas text[] not null default '{}'::text[],
  add column if not exists input_hash text;

create index if not exists idx_job_matches_hash
  on public.job_matches (user_id, resume_id, input_hash)
  where input_hash is not null;

alter table public.skill_gap_analyses
  add column if not exists partially_matching_skills text[] not null default '{}'::text[],
  add column if not exists improvement_plan text[] not null default '{}'::text[],
  add column if not exists input_hash text;

create index if not exists idx_skill_gap_hash
  on public.skill_gap_analyses (user_id, input_hash)
  where input_hash is not null;

-- 4. Portfolio enhancements: section ordering, visibility toggles & resume-synced data
alter table public.portfolio_settings
  add column if not exists section_order text[] not null default array[
    'about', 'education', 'skills', 'experience', 'internships', 'projects', 'certifications', 'achievements'
  ]::text[],
  add column if not exists show_education boolean not null default true,
  add column if not exists show_experience boolean not null default true,
  add column if not exists show_internships boolean not null default true,
  add column if not exists show_certifications boolean not null default true,
  add column if not exists resume_snapshot jsonb not null default '{}'::jsonb,
  add column if not exists last_synced_resume_id uuid references public.resumes(id) on delete set null,
  add column if not exists last_synced_at timestamptz;

-- 5. Upgraded public portfolio RPC exposing strictly approved fields only
create or replace function public.get_public_portfolio(p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  ps public.portfolio_settings%rowtype;
  sp public.student_profiles%rowtype;
  proj_json jsonb;
  snap jsonb;
begin
  select * into ps
  from public.portfolio_settings
  where slug = lower(trim(p_slug))
    and is_public = true;

  if not found then
    return null;
  end if;

  select * into sp
  from public.student_profiles
  where id = ps.user_id;

  if not found then
    return null;
  end if;

  snap := coalesce(ps.resume_snapshot, '{}'::jsonb);

  if ps.show_projects then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'title', p.title,
          'short_summary', p.short_summary,
          'description', p.description,
          'category', p.category,
          'tech_stack', p.tech_stack,
          'status', p.status,
          'start_date', p.start_date,
          'end_date', p.end_date,
          'contribution', p.contribution,
          'outcomes', p.outcomes,
          'repo_url', p.repo_url,
          'live_url', p.live_url,
          'ai_summary', p.ai_summary,
          'is_featured', p.is_featured
        )
        order by p.is_featured desc, p.updated_at desc
      ),
      '[]'::jsonb
    )
    into proj_json
    from public.student_projects p
    where p.user_id = ps.user_id
      and p.show_in_portfolio = true;
  else
    proj_json := '[]'::jsonb;
  end if;

  return jsonb_build_object(
    'slug', ps.slug,
    'theme', ps.theme,
    'headline', ps.headline,
    'bio', ps.bio,
    'social_links', ps.social_links,
    'section_order', ps.section_order,
    'full_name', sp.full_name,
    'email', case when ps.show_email then sp.email else null end,
    'phone', case when ps.show_phone then sp.phone else null end,
    'college_name', case when ps.show_college then sp.college_name else null end,
    'course_name', case when ps.show_course then sp.course_name else null end,
    'degree_type', case when ps.show_course then sp.degree_type else null end,
    'department', case when ps.show_course then sp.department else null end,
    'current_academic_year', case when ps.show_course then sp.current_academic_year else null end,
    'course_duration_years', case when ps.show_course then sp.course_duration_years else null end,
    'expected_graduation_year', case when ps.show_course then sp.expected_graduation_year else null end,
    'skills', case when ps.show_skills then sp.skills else '{}'::text[] end,
    'technical_skills', case when ps.show_skills then coalesce(snap -> 'technical_skills', '[]'::jsonb) else '[]'::jsonb end,
    'interests', case when ps.show_interests then sp.interests else '{}'::text[] end,
    'career_goals', case when ps.show_career_goals then sp.career_goals else null end,
    'achievements', case when ps.show_achievements then ps.achievements else '{}'::text[] end,
    'extracurriculars', case when ps.show_achievements then coalesce(snap -> 'extracurriculars', '[]'::jsonb) else '[]'::jsonb end,
    'education', case when ps.show_education then coalesce(snap -> 'education', '[]'::jsonb) else '[]'::jsonb end,
    'work_experience', case when ps.show_experience then coalesce(snap -> 'work_experience', '[]'::jsonb) else '[]'::jsonb end,
    'internships', case when ps.show_internships then coalesce(snap -> 'internships', '[]'::jsonb) else '[]'::jsonb end,
    'certifications', case when ps.show_certifications then coalesce(snap -> 'certifications', '[]'::jsonb) else '[]'::jsonb end,
    'soft_skills', case when ps.show_skills then coalesce(snap -> 'soft_skills', '[]'::jsonb) else '[]'::jsonb end,
    'resume_projects', case when ps.show_projects then coalesce(snap -> 'projects', '[]'::jsonb) else '[]'::jsonb end,
    'projects', proj_json,
    'updated_at', ps.updated_at
  );
end;
$$;

revoke all on function public.get_public_portfolio(text) from public;
grant execute on function public.get_public_portfolio(text) to anon, authenticated;
