-- ============================================================================
-- STUDENT 360 — Phase 1 Database Migration
-- File: supabase/migrations/0001_initial_schema.sql
--
-- Tables:
--   1. public.student_profiles (1:1 with auth.users)
--   2. public.tasks (minimal Phase 1 task foundation for JARVIS actions)
--
-- Security:
--   - Row Level Security (RLS) enabled on every table.
--   - Users can only SELECT, INSERT, UPDATE, and DELETE their own rows.
--   - Trigger auto-creates student_profiles row after auth.users insert.
--   - updated_at timestamps maintained by database trigger.
-- ============================================================================

-- Ensure pgcrypto is available for gen_random_uuid()
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Shared trigger function: keep updated_at current
-- ----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. public.student_profiles
-- ----------------------------------------------------------------------------
create table if not exists public.student_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 1 and char_length(full_name) <= 120),
  email text not null,
  profile_image text,
  phone text check (phone is null or char_length(phone) <= 30),
  college_name text check (college_name is null or char_length(college_name) <= 160),
  course_name text check (course_name is null or char_length(course_name) <= 140),
  degree_type text check (degree_type is null or char_length(degree_type) <= 80),
  department text check (department is null or char_length(department) <= 120),
  course_duration_years smallint check (
    course_duration_years is null
    or (course_duration_years >= 1 and course_duration_years <= 8)
  ),
  current_academic_year smallint check (
    current_academic_year is null
    or (current_academic_year >= 1 and current_academic_year <= 8)
  ),
  expected_graduation_year smallint check (
    expected_graduation_year is null
    or (expected_graduation_year >= 2000 and expected_graduation_year <= 2100)
  ),
  skills text[] not null default '{}'::text[],
  interests text[] not null default '{}'::text[],
  career_goals text check (career_goals is null or char_length(career_goals) <= 1500),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint valid_academic_year_within_duration check (
    current_academic_year is null
    or course_duration_years is null
    or current_academic_year <= course_duration_years
  )
);

comment on table public.student_profiles is
  'Private student profile linked 1:1 to auth.users. Protected by strict RLS.';

create trigger set_student_profiles_updated_at
  before update on public.student_profiles
  for each row
  execute function public.handle_updated_at();

-- Enable RLS
alter table public.student_profiles enable row level security;
alter table public.student_profiles force row level security;

-- RLS Policies: strictly scoped to auth.uid()
create policy "student_profiles_select_own"
  on public.student_profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "student_profiles_insert_own"
  on public.student_profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

create policy "student_profiles_update_own"
  on public.student_profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Explicitly deny deletes by default (account deletion should go through Auth/server admin flow).

-- ----------------------------------------------------------------------------
-- Secure auto-creation of student_profiles upon Supabase Auth registration
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  derived_name text;
begin
  derived_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if derived_name is null then
    derived_name := split_part(coalesce(new.email, 'Student'), '@', 1);
  end if;

  insert into public.student_profiles (id, full_name, email)
  values (new.id, left(derived_name, 120), coalesce(new.email, ''))
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. public.tasks (minimal Phase 1 foundation for JARVIS create_task action)
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'task_status') then
    create type public.task_status as enum ('pending', 'in_progress', 'completed');
  end if;
end
$$;

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 1 and char_length(title) <= 200),
  description text check (description is null or char_length(description) <= 2000),
  due_date date,
  status public.task_status not null default 'pending',
  client_request_id text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

comment on table public.tasks is
  'Minimal Phase 1 tasks table backing JARVIS task creation. Full Productivity module is planned for a later phase.';

create index if not exists idx_tasks_user_created
  on public.tasks (user_id, created_at desc);

-- Idempotency guard against duplicate task creation requests
create unique index if not exists idx_tasks_user_client_request
  on public.tasks (user_id, client_request_id)
  where client_request_id is not null;

create trigger set_tasks_updated_at
  before update on public.tasks
  for each row
  execute function public.handle_updated_at();

-- Enable RLS
alter table public.tasks enable row level security;
alter table public.tasks force row level security;

create policy "tasks_select_own"
  on public.tasks
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "tasks_insert_own"
  on public.tasks
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "tasks_update_own"
  on public.tasks
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "tasks_delete_own"
  on public.tasks
  for delete
  to authenticated
  using (auth.uid() = user_id);
