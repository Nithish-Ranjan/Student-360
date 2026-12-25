-- ============================================================================
-- STUDENT 360 — Phase 2 Database Migration: Student Growth Ecosystem
-- File: supabase/migrations/0003_phase2_growth_ecosystem.sql
--
-- Non-destructive extension of Phase 1 schema. Preserves all existing
-- Phase 1 tables and user data (student_profiles, tasks).
--
-- Security:
--   - Row Level Security (RLS) enabled & forced on every new table.
--   - Students can ONLY access their own private records (auth.uid() = user_id).
--   - github_oauth_tokens has ZERO client policies (service-role server-only).
--   - Public portfolios are served exclusively through get_public_portfolio(),
--     which exposes ONLY explicitly approved public fields when is_public = true.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. RESUME & CAREER TABLES
-- ----------------------------------------------------------------------------
create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 1 and char_length(title) <= 140),
  template text not null default 'classic_editorial' check (
    template in ('classic_editorial', 'modern_minimal', 'compact_technical')
  ),
  is_primary boolean not null default false,
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_resumes_user_updated
  on public.resumes (user_id, updated_at desc);

drop trigger if exists set_resumes_updated_at on public.resumes;
create trigger set_resumes_updated_at
  before update on public.resumes
  for each row
  execute function public.handle_updated_at();

alter table public.resumes enable row level security;
alter table public.resumes force row level security;

create policy "resumes_select_own" on public.resumes
  for select to authenticated using (auth.uid() = user_id);
create policy "resumes_insert_own" on public.resumes
  for insert to authenticated with check (auth.uid() = user_id);
create policy "resumes_update_own" on public.resumes
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "resumes_delete_own" on public.resumes
  for delete to authenticated using (auth.uid() = user_id);

-- Resume AI analyses
create table if not exists public.resume_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resume_id uuid not null references public.resumes(id) on delete cascade,
  overall_score smallint check (overall_score is null or (overall_score >= 0 and overall_score <= 100)),
  summary text not null,
  clarity_notes text,
  structure_notes text,
  completeness_notes text,
  relevance_notes text,
  strengths text[] not null default '{}'::text[],
  missing_info text[] not null default '{}'::text[],
  recommendations text[] not null default '{}'::text[],
  model_used text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_resume_analyses_user_created
  on public.resume_analyses (user_id, created_at desc);

alter table public.resume_analyses enable row level security;
alter table public.resume_analyses force row level security;

create policy "resume_analyses_select_own" on public.resume_analyses
  for select to authenticated using (auth.uid() = user_id);
create policy "resume_analyses_insert_own" on public.resume_analyses
  for insert to authenticated with check (auth.uid() = user_id);
create policy "resume_analyses_delete_own" on public.resume_analyses
  for delete to authenticated using (auth.uid() = user_id);

-- Job description comparisons
create table if not exists public.job_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resume_id uuid references public.resumes(id) on delete set null,
  job_title text check (job_title is null or char_length(job_title) <= 160),
  company_name text check (company_name is null or char_length(company_name) <= 160),
  job_description text not null check (char_length(trim(job_description)) >= 20),
  match_score smallint not null check (match_score >= 0 and match_score <= 100),
  explanation text not null,
  matching_skills text[] not null default '{}'::text[],
  missing_skills text[] not null default '{}'::text[],
  relevant_experience text[] not null default '{}'::text[],
  recommendations text[] not null default '{}'::text[],
  model_used text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_job_matches_user_created
  on public.job_matches (user_id, created_at desc);

alter table public.job_matches enable row level security;
alter table public.job_matches force row level security;

create policy "job_matches_select_own" on public.job_matches
  for select to authenticated using (auth.uid() = user_id);
create policy "job_matches_insert_own" on public.job_matches
  for insert to authenticated with check (auth.uid() = user_id);
create policy "job_matches_delete_own" on public.job_matches
  for delete to authenticated using (auth.uid() = user_id);

-- Skill gap analyses
create table if not exists public.skill_gap_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  resume_id uuid references public.resumes(id) on delete set null,
  target_role text not null check (char_length(trim(target_role)) >= 2 and char_length(target_role) <= 160),
  required_skills text[] not null default '{}'::text[],
  current_skills text[] not null default '{}'::text[],
  strengths text[] not null default '{}'::text[],
  skill_gaps text[] not null default '{}'::text[],
  recommended_resources jsonb not null default '[]'::jsonb,
  recommended_projects jsonb not null default '[]'::jsonb,
  model_used text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_skill_gap_user_created
  on public.skill_gap_analyses (user_id, created_at desc);

alter table public.skill_gap_analyses enable row level security;
alter table public.skill_gap_analyses force row level security;

create policy "skill_gap_select_own" on public.skill_gap_analyses
  for select to authenticated using (auth.uid() = user_id);
create policy "skill_gap_insert_own" on public.skill_gap_analyses
  for insert to authenticated with check (auth.uid() = user_id);
create policy "skill_gap_delete_own" on public.skill_gap_analyses
  for delete to authenticated using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 2. LEARNING HUB TABLES
-- ----------------------------------------------------------------------------
create table if not exists public.learning_resources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade, -- NULL = curated public catalog
  title text not null check (char_length(trim(title)) >= 2 and char_length(title) <= 180),
  provider text not null check (char_length(trim(provider)) >= 2 and char_length(provider) <= 100),
  description text check (description is null or char_length(description) <= 1000),
  category text not null default 'Software Engineering',
  skill_tags text[] not null default '{}'::text[],
  difficulty text not null default 'beginner' check (
    difficulty in ('beginner', 'intermediate', 'advanced')
  ),
  resource_type text not null default 'course' check (
    resource_type in ('course', 'documentation', 'roadmap', 'tutorial', 'book', 'video')
  ),
  external_url text not null check (external_url ~* '^https?://'),
  is_external boolean not null default true,
  is_verified boolean not null default false,
  estimated_hours numeric(5,1) check (estimated_hours is null or estimated_hours >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_learning_resources_category
  on public.learning_resources (category);
create index if not exists idx_learning_resources_user
  on public.learning_resources (user_id);

-- Prevent duplicate catalog seeds
create unique index if not exists idx_learning_resources_catalog_url
  on public.learning_resources (external_url)
  where user_id is null;

drop trigger if exists set_learning_resources_updated_at on public.learning_resources;
create trigger set_learning_resources_updated_at
  before update on public.learning_resources
  for each row
  execute function public.handle_updated_at();

alter table public.learning_resources enable row level security;
alter table public.learning_resources force row level security;

create policy "learning_resources_select_catalog_or_own" on public.learning_resources
  for select to authenticated using (user_id is null or auth.uid() = user_id);
create policy "learning_resources_insert_own" on public.learning_resources
  for insert to authenticated with check (auth.uid() = user_id and is_verified = false);
create policy "learning_resources_update_own" on public.learning_resources
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "learning_resources_delete_own" on public.learning_resources
  for delete to authenticated using (auth.uid() = user_id);

-- Seed verified external learning resources (real, accessible URLs — NO fake completion records)
insert into public.learning_resources
  (user_id, title, provider, description, category, skill_tags, difficulty, resource_type, external_url, is_external, is_verified, estimated_hours)
values
  (null, 'CS50x: Introduction to Computer Science', 'Harvard University (edX / OpenCourseWare)', 'Foundational computer science covering C, Python, SQL, web development, and algorithmic thinking.', 'Computer Science Foundations', array['C', 'Python', 'SQL', 'Algorithms', 'Computer Science'], 'beginner', 'course', 'https://cs50.harvard.edu/x/', true, true, 100),
  (null, 'Full Stack Open', 'University of Helsinki', 'Deep dive into modern web development with React, Redux, Node.js, REST, GraphQL, TypeScript, and PostgreSQL.', 'Web Development', array['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'GraphQL'], 'intermediate', 'course', 'https://fullstackopen.com/en/', true, true, 120),
  (null, 'MDN Web Docs: Learn Web Development', 'Mozilla Developer Network', 'Structured official reference and tutorials for HTML, CSS, JavaScript, accessibility, and browser APIs.', 'Web Development', array['HTML', 'CSS', 'JavaScript', 'Web APIs', 'Accessibility'], 'beginner', 'documentation', 'https://developer.mozilla.org/en-US/docs/Learn_web_development', true, true, 40),
  (null, 'The TypeScript Handbook', 'Microsoft TypeScript', 'Official guide covering TypeScript types, narrowing, generics, utility types, and compiler basics.', 'Programming Languages', array['TypeScript', 'JavaScript'], 'intermediate', 'documentation', 'https://www.typescriptlang.org/docs/handbook/intro.html', true, true, 12),
  (null, 'React Official Learn Guide', 'Meta React Team', 'Interactive official documentation covering components, state, hooks, effects, and architecture.', 'Web Development', array['React', 'JavaScript', 'Frontend'], 'beginner', 'documentation', 'https://react.dev/learn', true, true, 15),
  (null, 'Next.js App Router Foundations', 'Vercel / Next.js', 'Official interactive tutorial for App Router, Server Components, routing, and data fetching.', 'Web Development', array['Next.js', 'React', 'TypeScript'], 'intermediate', 'tutorial', 'https://nextjs.org/learn', true, true, 16),
  (null, 'PostgreSQL Official Tutorial', 'PostgreSQL Global Development Group', 'Hands-on SQL fundamentals, joins, aggregations, schemas, views, and transactions.', 'Databases', array['PostgreSQL', 'SQL', 'Databases'], 'beginner', 'documentation', 'https://www.postgresql.org/docs/current/tutorial.html', true, true, 10),
  (null, 'Supabase Official Documentation', 'Supabase', 'Official guides for Supabase Auth, Row Level Security, Postgres, Storage, and client SDKs.', 'Backend & Cloud', array['Supabase', 'PostgreSQL', 'RLS', 'Authentication'], 'beginner', 'documentation', 'https://supabase.com/docs', true, true, 8),
  (null, 'Developer Roadmaps', 'roadmap.sh', 'Community-curated visual career roadmaps for Frontend, Backend, Full Stack, AI/Data, and DevOps.', 'Career Roadmaps', array['Roadmap', 'Frontend', 'Backend', 'Full Stack', 'DevOps'], 'beginner', 'roadmap', 'https://roadmap.sh/', true, true, 4),
  (null, 'The Missing Semester of Your CS Education', 'MIT CSAIL', 'Practical tooling skills: shell scripting, Git, vim, debugging, profiling, and security hygiene.', 'Developer Tooling', array['Git', 'Linux', 'Shell', 'Debugging'], 'beginner', 'course', 'https://missing.csail.mit.edu/', true, true, 15),
  (null, 'The Official Python Tutorial', 'Python Software Foundation', 'Comprehensive official introduction to Python syntax, data structures, modules, and standard library.', 'Programming Languages', array['Python', 'Programming'], 'beginner', 'documentation', 'https://docs.python.org/3/tutorial/', true, true, 18),
  (null, 'Pro Git Book', 'Git SCM (Scott Chacon & Ben Straub)', 'Complete free book covering Git internals, branching, rebasing, collaboration, and workflows.', 'Developer Tooling', array['Git', 'Version Control', 'GitHub'], 'beginner', 'book', 'https://git-scm.com/book/en/v2', true, true, 14),
  (null, 'Practical Deep Learning for Coders', 'fast.ai', 'Free hands-on deep learning course focused on building real ML models with PyTorch and Python.', 'AI & Machine Learning', array['Machine Learning', 'Deep Learning', 'Python', 'PyTorch'], 'intermediate', 'course', 'https://course.fast.ai/', true, true, 60),
  (null, 'Google Machine Learning Crash Course', 'Google Developers', 'Self-paced ML fundamentals with interactive exercises covering regression, classification, and neural nets.', 'AI & Machine Learning', array['Machine Learning', 'Data Science', 'Python'], 'beginner', 'course', 'https://developers.google.com/machine-learning/crash-course', true, true, 15),
  (null, 'OWASP Top Ten Web Application Security', 'OWASP Foundation', 'Industry-standard awareness guide for critical web security risks and mitigation strategies.', 'Security', array['Security', 'Web Development', 'API Security'], 'intermediate', 'documentation', 'https://owasp.org/www-project-top-ten/', true, true, 6),
  (null, 'System Design Primer', 'GitHub Open Source (donnemartin)', 'Open-source guide to designing scalable distributed systems, caching, databases, and trade-offs.', 'System Design', array['System Design', 'Architecture', 'Backend', 'Scalability'], 'advanced', 'book', 'https://github.com/donnemartin/system-design-primer', true, true, 30)
on conflict (external_url) where user_id is null do nothing;

-- Learning paths (roadmaps)
create table if not exists public.learning_paths (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2 and char_length(title) <= 160),
  target_role text check (target_role is null or char_length(target_role) <= 140),
  description text check (description is null or char_length(description) <= 1000),
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_learning_paths_updated_at on public.learning_paths;
create trigger set_learning_paths_updated_at
  before update on public.learning_paths
  for each row
  execute function public.handle_updated_at();

alter table public.learning_paths enable row level security;
alter table public.learning_paths force row level security;

create policy "learning_paths_select_own" on public.learning_paths
  for select to authenticated using (auth.uid() = user_id);
create policy "learning_paths_insert_own" on public.learning_paths
  for insert to authenticated with check (auth.uid() = user_id);
create policy "learning_paths_update_own" on public.learning_paths
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "learning_paths_delete_own" on public.learning_paths
  for delete to authenticated using (auth.uid() = user_id);

-- Learning progress / student plan entries
create table if not exists public.learning_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  path_id uuid references public.learning_paths(id) on delete set null,
  resource_id uuid references public.learning_resources(id) on delete set null,
  title text not null check (char_length(trim(title)) >= 1 and char_length(title) <= 180),
  topic text check (topic is null or char_length(topic) <= 120),
  provider text check (provider is null or char_length(provider) <= 100),
  external_url text check (external_url is null or external_url ~* '^https?://'),
  is_bookmarked boolean not null default false,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'completed')),
  progress_percent smallint not null default 0 check (progress_percent >= 0 and progress_percent <= 100),
  notes text check (notes is null or char_length(notes) <= 2000),
  target_date date,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_learning_progress_user_status
  on public.learning_progress (user_id, status, updated_at desc);

create unique index if not exists idx_learning_progress_user_resource
  on public.learning_progress (user_id, resource_id)
  where resource_id is not null;

drop trigger if exists set_learning_progress_updated_at on public.learning_progress;
create trigger set_learning_progress_updated_at
  before update on public.learning_progress
  for each row
  execute function public.handle_updated_at();

alter table public.learning_progress enable row level security;
alter table public.learning_progress force row level security;

create policy "learning_progress_select_own" on public.learning_progress
  for select to authenticated using (auth.uid() = user_id);
create policy "learning_progress_insert_own" on public.learning_progress
  for insert to authenticated with check (auth.uid() = user_id);
create policy "learning_progress_update_own" on public.learning_progress
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "learning_progress_delete_own" on public.learning_progress
  for delete to authenticated using (auth.uid() = user_id);

-- Learning goals
create table if not exists public.learning_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2 and char_length(title) <= 180),
  target_skill text check (target_skill is null or char_length(target_skill) <= 100),
  target_date date,
  status text not null default 'active' check (status in ('active', 'completed')),
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_learning_goals_updated_at on public.learning_goals;
create trigger set_learning_goals_updated_at
  before update on public.learning_goals
  for each row
  execute function public.handle_updated_at();

alter table public.learning_goals enable row level security;
alter table public.learning_goals force row level security;

create policy "learning_goals_select_own" on public.learning_goals
  for select to authenticated using (auth.uid() = user_id);
create policy "learning_goals_insert_own" on public.learning_goals
  for insert to authenticated with check (auth.uid() = user_id);
create policy "learning_goals_update_own" on public.learning_goals
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "learning_goals_delete_own" on public.learning_goals
  for delete to authenticated using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 3. PROJECTS, GITHUB INTEGRATION & PORTFOLIO TABLES
-- ----------------------------------------------------------------------------
create table if not exists public.student_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 1 and char_length(title) <= 160),
  short_summary text check (short_summary is null or char_length(short_summary) <= 400),
  description text check (description is null or char_length(description) <= 4000),
  category text not null default 'Web Application',
  tech_stack text[] not null default '{}'::text[],
  status text not null default 'in_progress' check (
    status in ('planned', 'in_progress', 'completed', 'archived')
  ),
  start_date date,
  end_date date,
  contribution text check (contribution is null or char_length(contribution) <= 2000),
  outcomes text check (outcomes is null or char_length(outcomes) <= 2000),
  repo_url text check (repo_url is null or repo_url ~* '^https?://'),
  live_url text check (live_url is null or live_url ~* '^https?://'),
  github_repo_full_name text check (github_repo_full_name is null or char_length(github_repo_full_name) <= 200),
  ai_summary text,
  attachments jsonb not null default '[]'::jsonb,
  is_featured boolean not null default false,
  show_in_portfolio boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint valid_project_dates check (
    start_date is null or end_date is null or end_date >= start_date
  )
);

create index if not exists idx_student_projects_user_updated
  on public.student_projects (user_id, updated_at desc);

drop trigger if exists set_student_projects_updated_at on public.student_projects;
create trigger set_student_projects_updated_at
  before update on public.student_projects
  for each row
  execute function public.handle_updated_at();

alter table public.student_projects enable row level security;
alter table public.student_projects force row level security;

create policy "student_projects_select_own" on public.student_projects
  for select to authenticated using (auth.uid() = user_id);
create policy "student_projects_insert_own" on public.student_projects
  for insert to authenticated with check (auth.uid() = user_id);
create policy "student_projects_update_own" on public.student_projects
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "student_projects_delete_own" on public.student_projects
  for delete to authenticated using (auth.uid() = user_id);

-- GitHub public account connection metadata (NO tokens stored here!)
create table if not exists public.github_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  github_user_id bigint not null,
  github_login text not null,
  github_name text,
  avatar_url text,
  profile_url text,
  scope text,
  connected_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_github_connections_updated_at on public.github_connections;
create trigger set_github_connections_updated_at
  before update on public.github_connections
  for each row
  execute function public.handle_updated_at();

alter table public.github_connections enable row level security;
alter table public.github_connections force row level security;

create policy "github_connections_select_own" on public.github_connections
  for select to authenticated using (auth.uid() = user_id);
create policy "github_connections_delete_own" on public.github_connections
  for delete to authenticated using (auth.uid() = user_id);
-- Inserts/updates happen exclusively on the server after verified OAuth exchange.

-- Encrypted server-only GitHub OAuth token vault.
-- ZERO client policies: inaccessible via anon or authenticated JWTs.
-- Only the server-side Supabase service-role client can read/write ciphertext.
create table if not exists public.github_oauth_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_token_ciphertext text not null,
  token_type text,
  scope text,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.github_oauth_tokens enable row level security;
alter table public.github_oauth_tokens force row level security;
-- Intentionally NO policies created for anon or authenticated roles.

-- Selected GitHub repositories & AI metadata analysis
create table if not exists public.github_selected_repos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  repo_id bigint not null,
  full_name text not null,
  name text not null,
  description text,
  html_url text not null,
  homepage text,
  language text,
  topics text[] not null default '{}'::text[],
  is_private boolean not null default false,
  stargazers_count integer not null default 0,
  forks_count integer not null default 0,
  default_branch text,
  pushed_at timestamptz,
  analysis_json jsonb,
  ai_summary text,
  analyzed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, repo_id)
);

create index if not exists idx_github_selected_repos_user
  on public.github_selected_repos (user_id, updated_at desc);

drop trigger if exists set_github_selected_repos_updated_at on public.github_selected_repos;
create trigger set_github_selected_repos_updated_at
  before update on public.github_selected_repos
  for each row
  execute function public.handle_updated_at();

alter table public.github_selected_repos enable row level security;
alter table public.github_selected_repos force row level security;

create policy "github_selected_repos_select_own" on public.github_selected_repos
  for select to authenticated using (auth.uid() = user_id);
create policy "github_selected_repos_insert_own" on public.github_selected_repos
  for insert to authenticated with check (auth.uid() = user_id);
create policy "github_selected_repos_update_own" on public.github_selected_repos
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "github_selected_repos_delete_own" on public.github_selected_repos
  for delete to authenticated using (auth.uid() = user_id);

-- Portfolio settings & granular privacy controls
create table if not exists public.portfolio_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9\-]{2,60}$'),
  is_public boolean not null default false,
  headline text check (headline is null or char_length(headline) <= 180),
  bio text check (bio is null or char_length(bio) <= 2000),
  achievements text[] not null default '{}'::text[],
  theme text not null default 'editorial_ivory' check (
    theme in ('editorial_ivory', 'sage_minimal', 'classic_academic')
  ),
  show_email boolean not null default false,
  show_phone boolean not null default false,
  show_college boolean not null default true,
  show_course boolean not null default true,
  show_skills boolean not null default true,
  show_interests boolean not null default true,
  show_career_goals boolean not null default true,
  show_achievements boolean not null default true,
  show_projects boolean not null default true,
  social_links jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_portfolio_settings_updated_at on public.portfolio_settings;
create trigger set_portfolio_settings_updated_at
  before update on public.portfolio_settings
  for each row
  execute function public.handle_updated_at();

alter table public.portfolio_settings enable row level security;
alter table public.portfolio_settings force row level security;

create policy "portfolio_settings_select_own" on public.portfolio_settings
  for select to authenticated using (auth.uid() = user_id);
create policy "portfolio_settings_insert_own" on public.portfolio_settings
  for insert to authenticated with check (auth.uid() = user_id);
create policy "portfolio_settings_update_own" on public.portfolio_settings
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "portfolio_settings_delete_own" on public.portfolio_settings
  for delete to authenticated using (auth.uid() = user_id);

-- Public portfolio reader RPC: returns ONLY explicitly approved fields
-- when is_public = true. Never exposes user_id or hidden private data.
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
    'interests', case when ps.show_interests then sp.interests else '{}'::text[] end,
    'career_goals', case when ps.show_career_goals then sp.career_goals else null end,
    'achievements', case when ps.show_achievements then ps.achievements else '{}'::text[] end,
    'projects', proj_json,
    'updated_at', ps.updated_at
  );
end;
$$;

revoke all on function public.get_public_portfolio(text) from public;
grant execute on function public.get_public_portfolio(text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. PRODUCTIVITY TABLES (Non-destructive extension of Phase 1 public.tasks)
-- ----------------------------------------------------------------------------
alter table public.tasks
  add column if not exists priority text not null default 'medium' check (
    priority in ('low', 'medium', 'high')
  );

alter table public.tasks
  add column if not exists category text not null default 'general' check (
    char_length(trim(category)) >= 1 and char_length(category) <= 60
  );

alter table public.tasks
  add column if not exists is_deadline boolean not null default false;

alter table public.tasks
  add column if not exists completed_at timestamptz;

create index if not exists idx_tasks_user_due
  on public.tasks (user_id, due_date asc nulls last);

-- Schedule entries
create table if not exists public.schedule_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 1 and char_length(title) <= 160),
  category text not null default 'study' check (
    category in ('study', 'class', 'project', 'career', 'personal', 'deadline')
  ),
  entry_date date not null,
  start_time time not null,
  end_time time not null,
  location text check (location is null or char_length(location) <= 120),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint valid_schedule_time_range check (end_time > start_time)
);

-- Guard against exact duplicate entries on same user/date/time/title
create unique index if not exists idx_schedule_unique_slot
  on public.schedule_entries (user_id, entry_date, start_time, end_time, lower(trim(title)));

create index if not exists idx_schedule_user_date
  on public.schedule_entries (user_id, entry_date asc, start_time asc);

drop trigger if exists set_schedule_entries_updated_at on public.schedule_entries;
create trigger set_schedule_entries_updated_at
  before update on public.schedule_entries
  for each row
  execute function public.handle_updated_at();

alter table public.schedule_entries enable row level security;
alter table public.schedule_entries force row level security;

create policy "schedule_entries_select_own" on public.schedule_entries
  for select to authenticated using (auth.uid() = user_id);
create policy "schedule_entries_insert_own" on public.schedule_entries
  for insert to authenticated with check (auth.uid() = user_id);
create policy "schedule_entries_update_own" on public.schedule_entries
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "schedule_entries_delete_own" on public.schedule_entries
  for delete to authenticated using (auth.uid() = user_id);

-- Focused work timer sessions (records real elapsed duration)
create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  title text not null check (char_length(trim(title)) >= 1 and char_length(title) <= 160),
  planned_minutes smallint not null check (planned_minutes >= 1 and planned_minutes <= 240),
  actual_seconds integer not null check (actual_seconds >= 0 and actual_seconds <= 86400),
  status text not null default 'completed' check (status in ('completed', 'cancelled')),
  started_at timestamptz not null,
  ended_at timestamptz not null default timezone('utc', now()),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_focus_sessions_user_started
  on public.focus_sessions (user_id, started_at desc);

alter table public.focus_sessions enable row level security;
alter table public.focus_sessions force row level security;

create policy "focus_sessions_select_own" on public.focus_sessions
  for select to authenticated using (auth.uid() = user_id);
create policy "focus_sessions_insert_own" on public.focus_sessions
  for insert to authenticated with check (auth.uid() = user_id);
create policy "focus_sessions_delete_own" on public.focus_sessions
  for delete to authenticated using (auth.uid() = user_id);
