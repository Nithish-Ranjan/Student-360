-- ============================================================================
-- STUDENT 360 — Phase 3 Database Migration
-- Opportunities & Higher Education Ecosystem
-- File: supabase/migrations/0007_phase3_opportunities_higher_ed.sql
--
-- Non-destructive extension of Phase 1 & Phase 2 schemas.
-- Preserves all existing student profiles, tasks, resumes, projects & learning data.
--
-- Security:
--   - RLS enabled and FORCED on every Phase 3 table.
--   - Strict ownership scoping (auth.uid() = user_id) for all private student data.
--   - Server/DB-level Higher Education final-year enforcement via
--     public.is_final_year_student(auth.uid()) directly inside RLS policies.
--   - Seeded records contain strictly official government, foundation, exam, and
--     programme portal references with honest verification status
--     ('check_official_portal') — zero invented deadlines, amounts, or approvals.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. DATABASE-LEVEL FINAL-YEAR ELIGIBILITY CHECK (Supports any degree duration)
-- ----------------------------------------------------------------------------
create or replace function public.is_final_year_student(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.student_profiles sp
    where sp.id = p_user_id
      and sp.course_duration_years is not null
      and sp.current_academic_year is not null
      and sp.course_duration_years between 1 and 8
      and sp.current_academic_year between 1 and sp.course_duration_years
      and sp.current_academic_year = sp.course_duration_years
  );
$$;

revoke all on function public.is_final_year_student(uuid) from public;
grant execute on function public.is_final_year_student(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 1. SCHOLARSHIPS & GOVERNMENT SCHEMES
-- ----------------------------------------------------------------------------
create table if not exists public.scholarships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade, -- NULL = curated official portal entry
  name text not null check (char_length(trim(name)) >= 3 and char_length(name) <= 200),
  provider text not null check (char_length(trim(provider)) >= 2 and char_length(provider) <= 160),
  category text not null default 'central_govt' check (
    category in (
      'central_govt',
      'state_govt',
      'institution',
      'private',
      'merit',
      'need_based',
      'minority_category',
      'postgraduate',
      'fellowship_grant'
    )
  ),
  study_level text not null default 'all' check (
    study_level in ('ug', 'pg', 'doctoral', 'diploma', 'all')
  ),
  description text not null check (char_length(trim(description)) >= 10),
  eligibility_summary text not null default 'Check official eligibility guidelines on the provider portal.',
  eligible_degrees text[] not null default '{}'::text[],
  eligible_departments text[] not null default '{}'::text[],
  eligible_years int[] not null default '{}'::int[],
  requires_income_check boolean not null default false,
  requires_category_check boolean not null default false,
  min_gpa_percent numeric(5,2) check (min_gpa_percent is null or (min_gpa_percent >= 0 and min_gpa_percent <= 100)),
  financial_benefits text,
  required_documents text[] not null default '{}'::text[],
  opening_date date,
  deadline_date date,
  official_url text not null check (official_url ~* '^https?://'),
  source_name text not null,
  source_url text not null check (source_url ~* '^https?://'),
  availability_status text not null default 'check_official_portal' check (
    availability_status in ('open', 'upcoming', 'closed', 'check_official_portal')
  ),
  retrieved_at timestamptz not null default timezone('utc', now()),
  last_verified_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_scholarships_catalog_url
  on public.scholarships (official_url, name)
  where user_id is null;
create index if not exists idx_scholarships_category
  on public.scholarships (category);
create index if not exists idx_scholarships_user
  on public.scholarships (user_id);

drop trigger if exists set_scholarships_updated_at on public.scholarships;
create trigger set_scholarships_updated_at
  before update on public.scholarships
  for each row execute function public.handle_updated_at();

alter table public.scholarships enable row level security;
alter table public.scholarships force row level security;

create policy "scholarships_select_catalog_or_own" on public.scholarships
  for select to authenticated using (user_id is null or auth.uid() = user_id);
create policy "scholarships_insert_own" on public.scholarships
  for insert to authenticated with check (auth.uid() = user_id);
create policy "scholarships_update_own" on public.scholarships
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "scholarships_delete_own" on public.scholarships
  for delete to authenticated using (auth.uid() = user_id);

-- Unified scholarship saves & application tracker
create table if not exists public.scholarship_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scholarship_id uuid not null references public.scholarships(id) on delete cascade,
  status text not null default 'saved' check (
    status in ('saved', 'preparing', 'submitted', 'under_review', 'awarded', 'rejected', 'withdrawn')
  ),
  deadline_date date,
  document_checklist jsonb not null default '[]'::jsonb,
  notes text check (notes is null or char_length(notes) <= 3000),
  submitted_at date,
  outcome_notes text check (outcome_notes is null or char_length(outcome_notes) <= 1000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, scholarship_id)
);

create index if not exists idx_scholarship_apps_user
  on public.scholarship_applications (user_id, updated_at desc);

drop trigger if exists set_scholarship_apps_updated_at on public.scholarship_applications;
create trigger set_scholarship_apps_updated_at
  before update on public.scholarship_applications
  for each row execute function public.handle_updated_at();

alter table public.scholarship_applications enable row level security;
alter table public.scholarship_applications force row level security;

create policy "scholarship_apps_select_own" on public.scholarship_applications
  for select to authenticated using (auth.uid() = user_id);
create policy "scholarship_apps_insert_own" on public.scholarship_applications
  for insert to authenticated with check (auth.uid() = user_id);
create policy "scholarship_apps_update_own" on public.scholarship_applications
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "scholarship_apps_delete_own" on public.scholarship_applications
  for delete to authenticated using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 2. UNIFIED OPPORTUNITIES (Internships, Jobs, Hackathons, Fellowships, etc.)
-- ----------------------------------------------------------------------------
create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade, -- NULL = verified official portal entry
  title text not null check (char_length(trim(title)) >= 3 and char_length(title) <= 200),
  organization text not null check (char_length(trim(organization)) >= 2 and char_length(organization) <= 160),
  opportunity_type text not null check (
    opportunity_type in (
      'internship',
      'job',
      'hackathon',
      'fellowship',
      'competition',
      'student_programme',
      'industry_challenge'
    )
  ),
  description text not null check (char_length(trim(description)) >= 10),
  required_skills text[] not null default '{}'::text[],
  eligibility_text text not null default 'Verify eligibility criteria on the official posting.',
  eligible_degrees text[] not null default '{}'::text[],
  eligible_years int[] not null default '{}'::int[],
  location text,
  work_mode text not null default 'unspecified' check (
    work_mode in ('remote', 'onsite', 'hybrid', 'unspecified')
  ),
  compensation_type text not null default 'unspecified' check (
    compensation_type in ('paid', 'unpaid', 'prize', 'stipend', 'unspecified')
  ),
  compensation_text text,
  deadline_date date,
  official_url text not null check (official_url ~* '^https?://'),
  source_name text not null,
  source_url text not null check (source_url ~* '^https?://'),
  availability_status text not null default 'check_official_portal' check (
    availability_status in ('open', 'upcoming', 'closed', 'check_official_portal')
  ),
  retrieved_at timestamptz not null default timezone('utc', now()),
  last_verified_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_opportunities_catalog_url
  on public.opportunities (official_url, title)
  where user_id is null;
create index if not exists idx_opportunities_type
  on public.opportunities (opportunity_type);
create index if not exists idx_opportunities_user
  on public.opportunities (user_id);

drop trigger if exists set_opportunities_updated_at on public.opportunities;
create trigger set_opportunities_updated_at
  before update on public.opportunities
  for each row execute function public.handle_updated_at();

alter table public.opportunities enable row level security;
alter table public.opportunities force row level security;

create policy "opportunities_select_catalog_or_own" on public.opportunities
  for select to authenticated using (user_id is null or auth.uid() = user_id);
create policy "opportunities_insert_own" on public.opportunities
  for insert to authenticated with check (auth.uid() = user_id);
create policy "opportunities_update_own" on public.opportunities
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "opportunities_delete_own" on public.opportunities
  for delete to authenticated using (auth.uid() = user_id);

-- Opportunity saves & application tracker
create table if not exists public.opportunity_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  status text not null default 'interested' check (
    status in ('interested', 'preparing', 'applied', 'interview', 'selected', 'rejected', 'withdrawn')
  ),
  deadline_date date,
  applied_at date,
  follow_up_date date,
  notes text check (notes is null or char_length(notes) <= 3000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, opportunity_id)
);

create index if not exists idx_opportunity_apps_user
  on public.opportunity_applications (user_id, updated_at desc);

drop trigger if exists set_opportunity_apps_updated_at on public.opportunity_applications;
create trigger set_opportunity_apps_updated_at
  before update on public.opportunity_applications
  for each row execute function public.handle_updated_at();

alter table public.opportunity_applications enable row level security;
alter table public.opportunity_applications force row level security;

create policy "opportunity_apps_select_own" on public.opportunity_applications
  for select to authenticated using (auth.uid() = user_id);
create policy "opportunity_apps_insert_own" on public.opportunity_applications
  for insert to authenticated with check (auth.uid() = user_id);
create policy "opportunity_apps_update_own" on public.opportunity_applications
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "opportunity_apps_delete_own" on public.opportunity_applications
  for delete to authenticated using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3. RESEARCH & INNOVATION WORKSPACE
-- ----------------------------------------------------------------------------
create table if not exists public.research_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2 and char_length(name) <= 120),
  description text check (description is null or char_length(description) <= 500),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, name)
);

drop trigger if exists set_research_collections_updated_at on public.research_collections;
create trigger set_research_collections_updated_at
  before update on public.research_collections
  for each row execute function public.handle_updated_at();

alter table public.research_collections enable row level security;
alter table public.research_collections force row level security;

create policy "research_collections_select_own" on public.research_collections
  for select to authenticated using (auth.uid() = user_id);
create policy "research_collections_insert_own" on public.research_collections
  for insert to authenticated with check (auth.uid() = user_id);
create policy "research_collections_update_own" on public.research_collections
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "research_collections_delete_own" on public.research_collections
  for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.research_papers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  collection_id uuid references public.research_collections(id) on delete set null,
  source_provider text not null check (source_provider in ('openalex', 'crossref', 'arxiv', 'manual')),
  external_id text not null,
  doi text,
  title text not null check (char_length(trim(title)) >= 2),
  authors text[] not null default '{}'::text[],
  abstract text,
  published_date text,
  venue text,
  citation_count int,
  is_open_access boolean not null default false,
  open_access_url text,
  source_url text not null check (source_url ~* '^https?://'),
  reading_status text not null default 'to_read' check (reading_status in ('to_read', 'reading', 'completed')),
  notes text check (notes is null or char_length(notes) <= 5000),
  annotations text[] not null default '{}'::text[],
  ai_summary text,
  ai_summary_model text,
  retrieved_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, source_provider, external_id)
);

create index if not exists idx_research_papers_user
  on public.research_papers (user_id, updated_at desc);

drop trigger if exists set_research_papers_updated_at on public.research_papers;
create trigger set_research_papers_updated_at
  before update on public.research_papers
  for each row execute function public.handle_updated_at();

alter table public.research_papers enable row level security;
alter table public.research_papers force row level security;

create policy "research_papers_select_own" on public.research_papers
  for select to authenticated using (auth.uid() = user_id);
create policy "research_papers_insert_own" on public.research_papers
  for insert to authenticated with check (auth.uid() = user_id);
create policy "research_papers_update_own" on public.research_papers
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "research_papers_delete_own" on public.research_papers
  for delete to authenticated using (auth.uid() = user_id);

create table if not exists public.research_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2 and char_length(title) <= 200),
  description text check (description is null or char_length(description) <= 3000),
  topic_tags text[] not null default '{}'::text[],
  status text not null default 'exploring' check (status in ('exploring', 'drafting', 'active', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_research_ideas_updated_at on public.research_ideas;
create trigger set_research_ideas_updated_at
  before update on public.research_ideas
  for each row execute function public.handle_updated_at();

alter table public.research_ideas enable row level security;
alter table public.research_ideas force row level security;

create policy "research_ideas_select_own" on public.research_ideas
  for select to authenticated using (auth.uid() = user_id);
create policy "research_ideas_insert_own" on public.research_ideas
  for insert to authenticated with check (auth.uid() = user_id);
create policy "research_ideas_update_own" on public.research_ideas
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "research_ideas_delete_own" on public.research_ideas
  for delete to authenticated using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 4. HIGHER EDUCATION (STRICT FINAL-YEAR RLS ENFORCEMENT)
-- ----------------------------------------------------------------------------
create table if not exists public.higher_ed_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade, -- NULL = verified official portal entry
  entry_type text not null check (entry_type in ('university_program', 'entrance_exam', 'study_abroad')),
  name text not null check (char_length(trim(name)) >= 3 and char_length(name) <= 200),
  institution text not null,
  country text not null default 'India',
  description text not null,
  eligibility_summary text not null default 'Verify exact criteria on the official admissions portal.',
  required_documents text[] not null default '{}'::text[],
  entrance_exams text[] not null default '{}'::text[],
  deadline_date date,
  official_url text not null check (official_url ~* '^https?://'),
  source_name text not null,
  source_url text not null check (source_url ~* '^https?://'),
  availability_status text not null default 'check_official_portal' check (
    availability_status in ('open', 'upcoming', 'closed', 'check_official_portal')
  ),
  retrieved_at timestamptz not null default timezone('utc', now()),
  last_verified_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create unique index if not exists idx_higher_ed_programs_catalog_url
  on public.higher_ed_programs (official_url, name)
  where user_id is null;

drop trigger if exists set_higher_ed_programs_updated_at on public.higher_ed_programs;
create trigger set_higher_ed_programs_updated_at
  before update on public.higher_ed_programs
  for each row execute function public.handle_updated_at();

alter table public.higher_ed_programs enable row level security;
alter table public.higher_ed_programs force row level security;

create policy "higher_ed_programs_select_final_year" on public.higher_ed_programs
  for select to authenticated
  using (
    public.is_final_year_student(auth.uid())
    and (user_id is null or auth.uid() = user_id)
  );
create policy "higher_ed_programs_insert_final_year" on public.higher_ed_programs
  for insert to authenticated
  with check (
    public.is_final_year_student(auth.uid())
    and auth.uid() = user_id
  );
create policy "higher_ed_programs_update_final_year" on public.higher_ed_programs
  for update to authenticated
  using (public.is_final_year_student(auth.uid()) and auth.uid() = user_id)
  with check (public.is_final_year_student(auth.uid()) and auth.uid() = user_id);
create policy "higher_ed_programs_delete_final_year" on public.higher_ed_programs
  for delete to authenticated
  using (public.is_final_year_student(auth.uid()) and auth.uid() = user_id);

create table if not exists public.higher_ed_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  program_id uuid not null references public.higher_ed_programs(id) on delete cascade,
  status text not null default 'saved' check (
    status in ('saved', 'preparing_exam', 'preparing_application', 'applied', 'admitted', 'waitlisted', 'rejected', 'withdrawn')
  ),
  exam_plan text check (exam_plan is null or char_length(exam_plan) <= 500),
  target_exam_date date,
  deadline_date date,
  checklist jsonb not null default '[]'::jsonb,
  notes text check (notes is null or char_length(notes) <= 3000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, program_id)
);

drop trigger if exists set_higher_ed_apps_updated_at on public.higher_ed_applications;
create trigger set_higher_ed_apps_updated_at
  before update on public.higher_ed_applications
  for each row execute function public.handle_updated_at();

alter table public.higher_ed_applications enable row level security;
alter table public.higher_ed_applications force row level security;

create policy "higher_ed_apps_select_final_year" on public.higher_ed_applications
  for select to authenticated
  using (public.is_final_year_student(auth.uid()) and auth.uid() = user_id);
create policy "higher_ed_apps_insert_final_year" on public.higher_ed_applications
  for insert to authenticated
  with check (public.is_final_year_student(auth.uid()) and auth.uid() = user_id);
create policy "higher_ed_apps_update_final_year" on public.higher_ed_applications
  for update to authenticated
  using (public.is_final_year_student(auth.uid()) and auth.uid() = user_id)
  with check (public.is_final_year_student(auth.uid()) and auth.uid() = user_id);
create policy "higher_ed_apps_delete_final_year" on public.higher_ed_applications
  for delete to authenticated
  using (public.is_final_year_student(auth.uid()) and auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 5. SEED OFFICIAL VERIFIED PORTAL REFERENCES ONLY
--    No fabricated deadlines, award amounts, or fake availability claims.
-- ----------------------------------------------------------------------------
insert into public.scholarships
  (user_id, name, provider, category, study_level, description, eligibility_summary, eligible_degrees, requires_income_check, requires_category_check, required_documents, official_url, source_name, source_url, availability_status)
values
  (null, 'National Scholarship Portal (NSP) — Central & State Schemes', 'Ministry of Electronics & IT, Government of India', 'central_govt', 'all', 'Official single-window Indian government portal hosting central sector, state, and ministry-sponsored merit, need-based, and minority scholarships.', 'Eligibility varies by scheme (income, category, institution, and academic merit). Confirm on NSP.', array['Diploma', 'Bachelor''s (B.Tech / B.E.)', 'Bachelor''s (B.Sc / B.A / B.Com)', 'Master''s (M.Tech / M.Sc / M.A / MBA)', 'Doctoral (Ph.D.)'], true, true, array['Aadhaar / ID Proof', 'Bank Passbook', 'Bonafide Certificate', 'Income Certificate', 'Previous Academic Marksheet'], 'https://scholarships.gov.in/', 'National Scholarship Portal (Govt. of India)', 'https://scholarships.gov.in/', 'check_official_portal'),
  (null, 'AICTE Pragati, Saksham & PG Scholarship Schemes', 'All India Council for Technical Education (AICTE)', 'central_govt', 'ug', 'Official AICTE scholarship programmes supporting women in technical education (Pragati), differently-abled students (Saksham), and GATE/GPAT-qualified PG scholars.', 'Applies to AICTE-approved institutions; check specific family income, gender, disability, or GATE criteria.', array['Diploma', 'Bachelor''s (B.Tech / B.E.)', 'Master''s (M.Tech / M.Sc / M.A / MBA)'], true, true, array['Institution Verification Letter', 'Admission Letter', 'Academic Marksheets', 'Income / Category Certificate if applicable'], 'https://www.aicte-india.org/schemes/students-development-schemes', 'AICTE Official Portal', 'https://www.aicte-india.org/schemes/students-development-schemes', 'check_official_portal'),
  (null, 'UGC Student Scholarships & Fellowships', 'University Grants Commission (UGC), India', 'fellowship_grant', 'pg', 'Official UGC gateway for postgraduate merit scholarships, single girl child schemes, and doctoral research fellowships (including JRF/NET-linked grants).', 'Primarily for UGC-recognized university PG and Ph.D. scholars; verify scheme-specific conditions.', array['Master''s (M.Tech / M.Sc / M.A / MBA)', 'Doctoral (Ph.D.)'], false, true, array['Degree Certificate', 'University Enrolment Proof', 'Bank Account Details', 'Qualifying Exam Scorecard if required'], 'https://www.ugc.gov.in/Scholarships', 'University Grants Commission (UGC)', 'https://www.ugc.gov.in/Scholarships', 'check_official_portal'),
  (null, 'PMRF — Prime Minister''s Research Fellows Scheme', 'Ministry of Education, Government of India', 'fellowship_grant', 'doctoral', 'National doctoral fellowship supporting high-performing engineering and science graduates pursuing Ph.D. programmes at participating premier institutions.', 'Verify direct-entry and lateral-entry GPA/GATE and participating-institution criteria on the official portal.', array['Bachelor''s (B.Tech / B.E.)', 'Integrated Master''s', 'Master''s (M.Tech / M.Sc / M.A / MBA)', 'Doctoral (Ph.D.)'], false, false, array['Transcripts', 'Research Proposal / Statement of Purpose', 'Recommendation Letters', 'GATE Scorecard (where required)'], 'https://www.pmrf.in/', 'PMRF Official Portal', 'https://www.pmrf.in/', 'check_official_portal'),
  (null, 'Vidya Lakshmi Education Loan & Scholarship Gateway', 'Ministry of Finance & Ministry of Education, India', 'need_based', 'all', 'Government-backed portal connecting students with nationalized bank education loans and linked scholarship information through a common application.', 'Open to Indian students holding admission to recognized courses; check scheme-specific terms.', array[]::text[], true, false, array['Admission Offer Letter', 'Fee Structure', 'Academic Records', 'Parent Income Proof', 'KYC Documents'], 'https://www.vidyalakshmi.co.in/', 'Vidya Lakshmi Portal', 'https://www.vidyalakshmi.co.in/', 'check_official_portal'),
  (null, 'Chevening Scholarships (UK Postgraduate)', 'UK Foreign, Commonwealth & Development Office', 'postgraduate', 'pg', 'International scholarship programme funding eligible graduates for one-year taught master''s degrees in the United Kingdom.', 'Requires undergraduate degree, work-experience minimum, and return-to-home-country commitment; verify on Chevening.', array['Bachelor''s (B.Tech / B.E.)', 'Bachelor''s (B.Sc / B.A / B.Com)', 'Integrated Master''s'], false, false, array['Undergraduate Transcripts', 'Two References', 'UK University Applications', 'English Proficiency Proof'], 'https://www.chevening.org/scholarships/', 'Chevening Official Website', 'https://www.chevening.org/scholarships/', 'check_official_portal'),
  (null, 'DAAD Study Scholarships (Germany)', 'German Academic Exchange Service (DAAD)', 'postgraduate', 'pg', 'Official DAAD scholarship database covering master''s, research grants, and doctoral opportunities at German universities.', 'Eligibility varies strictly by programme, home country, and academic background.', array['Bachelor''s (B.Tech / B.E.)', 'Bachelor''s (B.Sc / B.A / B.Com)', 'Master''s (M.Tech / M.Sc / M.A / MBA)', 'Doctoral (Ph.D.)'], false, false, array['CV', 'Letter of Motivation', 'Academic Transcripts', 'Language Certificate', 'Reference Letters'], 'https://www.daad.de/en/studying-in-germany/scholarships/', 'DAAD Official Portal', 'https://www.daad.de/en/studying-in-germany/scholarships/', 'check_official_portal'),
  (null, 'Fulbright-Nehru Master''s Fellowships', 'USIEF (United States–India Educational Foundation)', 'postgraduate', 'pg', 'Binational fellowship supporting outstanding Indian graduates pursuing master''s degrees at U.S. institutions in designated fields.', 'Verify degree equivalency, work experience, leadership, and English proficiency criteria on USIEF.', array['Bachelor''s (B.Tech / B.E.)', 'Bachelor''s (B.Sc / B.A / B.Com)', 'Master''s (M.Tech / M.Sc / M.A / MBA)'], false, false, array['Academic Transcripts', 'Personal Statement', 'Study Objective Essay', 'Three Recommendation Letters', 'TOEFL/IELTS Score'], 'https://www.usief.org.in/Fellowships/Fulbright-Nehru-Masters-Fellowships.aspx', 'USIEF Official Website', 'https://www.usief.org.in/Fellowships/Fulbright-Nehru-Masters-Fellowships.aspx', 'check_official_portal')
on conflict (official_url, name) where user_id is null do nothing;

insert into public.opportunities
  (user_id, title, organization, opportunity_type, description, required_skills, eligibility_text, work_mode, compensation_type, official_url, source_name, source_url, availability_status)
values
  (null, 'Google Summer of Code (GSoC)', 'Google Open Source', 'student_programme', 'Global online programme introducing new contributors to open-source software development with mentoring organizations.', array['Git', 'GitHub', 'Open Source'], 'Check current contributor age, eligibility, and programme timeline on Google''s official GSoC portal.', 'remote', 'stipend', 'https://summerofcode.withgoogle.com/', 'Google Open Source', 'https://summerofcode.withgoogle.com/', 'check_official_portal'),
  (null, 'Smart India Hackathon (SIH)', 'Ministry of Education''s Innovation Cell, India', 'hackathon', 'Nationwide student hackathon solving real-world problem statements submitted by ministries, departments, and industry partners.', array['Problem Solving', 'Teamwork'], 'Open to teams from recognized Indian higher-education institutions per annual guidelines.', 'onsite', 'prize', 'https://www.sih.gov.in/', 'Smart India Hackathon Official Portal', 'https://www.sih.gov.in/', 'check_official_portal'),
  (null, 'Outreachy Open-Source Internships', 'Software Freedom Conservancy', 'internship', 'Paid remote internships contributing to free and open-source software projects across engineering, design, and documentation.', array['Git', 'Communication'], 'Verify applicant eligibility rules and cohort dates on the official Outreachy website.', 'remote', 'stipend', 'https://www.outreachy.org/', 'Outreachy Official Portal', 'https://www.outreachy.org/', 'check_official_portal'),
  (null, 'MLH Global Hackathons Directory', 'Major League Hacking', 'hackathon', 'Official directory of accredited student-run hackathons held online and in person worldwide throughout the year.', array['Problem Solving', 'Git'], 'Check individual event registration deadlines and student eligibility on each event page.', 'hybrid', 'unspecified', 'https://mlh.io/seasons/2025/events', 'Major League Hacking', 'https://mlh.io/seasons/2025/events', 'check_official_portal'),
  (null, 'Kaggle Machine Learning Competitions', 'Kaggle (Google)', 'competition', 'Public data science and machine learning competitions featuring real datasets, notebooks, and industry challenges.', array['Python', 'Machine Learning', 'Pandas'], 'Individual competition rules, eligibility, and deadlines vary per challenge.', 'remote', 'prize', 'https://www.kaggle.com/competitions', 'Kaggle Official Portal', 'https://www.kaggle.com/competitions', 'check_official_portal'),
  (null, 'National Career Service (NCS) Internships & Jobs', 'Ministry of Labour & Employment, India', 'job', 'Official Indian government portal aggregating verified job postings, internships, and career counselling services.', array[]::text[], 'Individual employer eligibility, location, and deadlines are shown on each posting.', 'unspecified', 'unspecified', 'https://www.ncs.gov.in/', 'National Career Service Portal', 'https://www.ncs.gov.in/', 'check_official_portal'),
  (null, 'AICTE National Internship Portal', 'All India Council for Technical Education (AICTE)', 'internship', 'Official internship aggregator connecting Indian college students with government, PSU, and private-sector internships.', array[]::text[], 'Open to enrolled students at recognized institutions; verify each listing directly.', 'unspecified', 'unspecified', 'https://internship.aicte-india.org/', 'AICTE Internship Portal', 'https://internship.aicte-india.org/', 'check_official_portal'),
  (null, 'GitHub Global Campus & Student Programmes', 'GitHub Education', 'student_programme', 'Official GitHub Education hub hosting student developer packs, Campus Experts applications, and community programmes.', array['Git', 'GitHub'], 'Requires verified student status through an accredited institution email or ID.', 'remote', 'unpaid', 'https://education.github.com/experiences/foundations_certificate', 'GitHub Education', 'https://education.github.com/experiences/foundations_certificate', 'check_official_portal')
on conflict (official_url, title) where user_id is null do nothing;

insert into public.higher_ed_programs
  (user_id, entry_type, name, institution, country, description, eligibility_summary, required_documents, entrance_exams, official_url, source_name, source_url, availability_status)
values
  (null, 'entrance_exam', 'GATE (Graduate Aptitude Test in Engineering)', 'IISc / IITs (National Coordinating Board)', 'India', 'National examination assessing engineering, technology, and science graduates for M.Tech/Ph.D. admissions and participating PSU opportunities.', 'Open to eligible final-year students and graduates; confirm current paper eligibility and dates on the official GATE portal.', array['Degree / Final-Year Certificate', 'Government Photo ID', 'Category Certificate if applicable'], array['GATE'], 'https://gate2026.iitg.ac.in/', 'Official GATE Portal', 'https://gate2026.iitg.ac.in/', 'check_official_portal'),
  (null, 'entrance_exam', 'CAT (Common Admission Test)', 'Indian Institutes of Management (IIMs)', 'India', 'National management entrance examination for MBA/PGDM admissions across IIMs and participating Indian business schools.', 'Check minimum bachelor''s percentage and final-year appearing rules on the official IIMCAT site.', array['Undergraduate Marksheets', 'Final-Year Certificate', 'Photo ID'], array['CAT'], 'https://iimcat.ac.in/', 'IIMCAT Official Portal', 'https://iimcat.ac.in/', 'check_official_portal'),
  (null, 'entrance_exam', 'CUET PG (Common University Entrance Test — PG)', 'National Testing Agency (NTA)', 'India', 'Single national examination for postgraduate admissions across participating central, state, and private universities in India.', 'Verify course-specific subject papers and university eligibility on NTA''s official portal.', array['Undergraduate Transcripts', 'ID Proof', 'Category Certificate if applicable'], array['CUET PG'], 'https://exams.nta.ac.in/CUET-PG/', 'NTA CUET PG Official Portal', 'https://exams.nta.ac.in/CUET-PG/', 'check_official_portal'),
  (null, 'entrance_exam', 'GRE General Test', 'ETS (Educational Testing Service)', 'International', 'Standardized graduate admissions test accepted by many master''s and doctoral programmes worldwide.', 'Check individual target university score requirements and test availability on ETS.', array['Passport / Valid ID'], array['GRE'], 'https://www.ets.org/gre.html', 'ETS Official Website', 'https://www.ets.org/gre.html', 'check_official_portal'),
  (null, 'entrance_exam', 'IELTS Academic', 'British Council / IDP / Cambridge', 'International', 'Widely accepted English proficiency test for international undergraduate and postgraduate university admissions.', 'Verify minimum band scores required by each target university before booking.', array['Valid Passport'], array['IELTS'], 'https://ielts.org/', 'IELTS Official Website', 'https://ielts.org/', 'check_official_portal'),
  (null, 'entrance_exam', 'TOEFL iBT', 'ETS (Educational Testing Service)', 'International', 'Academic English proficiency examination accepted by universities across North America, Europe, and Asia.', 'Confirm score validity and target programme minimums on ETS and university admissions pages.', array['Valid Passport'], array['TOEFL'], 'https://www.ets.org/toefl.html', 'ETS Official Website', 'https://www.ets.org/toefl.html', 'check_official_portal'),
  (null, 'study_abroad', 'Study in Germany — DAAD International Programmes', 'DAAD (German Academic Exchange Service)', 'Germany', 'Official searchable database of accredited bachelor''s, master''s, and doctoral programmes taught in English and German.', 'Filter programmes directly by degree, language, and tuition policy on DAAD.', array['Transcripts', 'CV', 'Statement of Purpose', 'Language Proof', 'References'], array['IELTS', 'TOEFL', 'GRE (programme-dependent)'], 'https://www2.daad.de/deutschland/studienangebote/international-programmes/en/', 'DAAD Official Database', 'https://www2.daad.de/deutschland/studienangebote/international-programmes/en/', 'check_official_portal'),
  (null, 'study_abroad', 'Study UK — Official Postgraduate Directory', 'British Council', 'United Kingdom', 'Official UK government-backed portal listing accredited postgraduate degrees, tuition guidance, and visa requirements.', 'Verify university entry requirements and scholarship deadlines directly on institutional pages.', array['Degree Transcripts', 'Personal Statement', 'Academic References', 'English Test Score'], array['IELTS', 'TOEFL'], 'https://study-uk.britishcouncil.org/', 'British Council Study UK', 'https://study-uk.britishcouncil.org/', 'check_official_portal')
on conflict (official_url, name) where user_id is null do nothing;
