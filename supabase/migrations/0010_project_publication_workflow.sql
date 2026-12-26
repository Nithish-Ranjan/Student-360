-- ============================================================================
-- STUDENT 360 — Project Review, Publication Lifecycle & Research Sharing
-- File: supabase/migrations/0010_project_publication_workflow.sql
--
-- Non-destructive extension preserving all existing student records.
--
-- Key changes:
--   1. Adds backend-enforced publication lifecycle on public.student_projects:
--      draft | needs_review | ready_to_publish | published | unpublished
--   2. Changes default show_in_portfolio to FALSE so new projects and GitHub
--      imports NEVER publish automatically without student review & approval.
--   3. Upgrades public.get_public_portfolio(p_slug) so public portfolios display
--      ONLY projects where show_in_portfolio = true AND publication_status = 'published'.
--   4. Distinguishes saved external research papers from student-authored/shared
--      research outputs with explicit confirmation timestamps.
-- ============================================================================

-- 1. Project publication lifecycle columns
alter table public.student_projects
  add column if not exists publication_status text not null default 'draft' check (
    publication_status in ('draft', 'needs_review', 'ready_to_publish', 'published', 'unpublished')
  ),
  add column if not exists last_reviewed_at timestamptz,
  add column if not exists review_summary jsonb not null default '{}'::jsonb,
  add column if not exists published_at timestamptz;

alter table public.student_projects
  alter column show_in_portfolio set default false;

-- Backfill existing rows cleanly without losing already-approved portfolio items
update public.student_projects
set publication_status = case
      when show_in_portfolio = true then 'published'
      else 'draft'
    end,
    published_at = case
      when show_in_portfolio = true and published_at is null then updated_at
      else published_at
    end
where publication_status = 'draft'
  and show_in_portfolio = true;

create index if not exists idx_student_projects_pub_status
  on public.student_projects (user_id, publication_status);

-- 2. Research sharing metadata (distinguishes saved external papers from shared work)
alter table public.research_papers
  add column if not exists is_shared boolean not null default false,
  add column if not exists shared_confirmed_at timestamptz;

alter table public.research_ideas
  add column if not exists publication_status text not null default 'draft' check (
    publication_status in ('draft', 'ready_to_share', 'shared')
  ),
  add column if not exists shared_confirmed_at timestamptz;

-- 3. Upgrade public portfolio RPC to enforce explicit project publication_status = 'published'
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
      and p.show_in_portfolio = true
      and p.publication_status = 'published';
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
