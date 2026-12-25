-- ============================================================================
-- STUDENT 360 — Phase 3 Final Source Review Corrections
-- File: supabase/migrations/0008_phase3_final_review_corrections.sql
--
-- Non-destructive extension preserving all Phase 1, Phase 2, and Phase 3 data.
--
-- Key hardening:
--   1. Genuine academic verification columns on public.student_profiles
--      (students CANNOT modify their own verification status via client/RLS;
--      protected by BEFORE UPDATE trigger + auto-reset on timeline edits).
--   2. Higher Education final-year gate (public.is_final_year_student) now
--      REQUIRES academic_verification_status = 'verified' + verified_at +
--      verification_source, NOT merely self-reported year === duration.
--   3. Honest record provenance (record_kind, verification_status) and
--      nullable last_verified_at on scholarships, opportunities, and
--      higher_ed_programs (user-submitted rows are NEVER marked verified!).
--   4. Replaces outdated MLH 2025 & GATE 2026 seeded links with evergreen
--      official portals verified live (mlh.io/events, gate.iisc.ac.in).
-- ============================================================================

-- 1. Academic verification columns on student_profiles
alter table public.student_profiles
  add column if not exists academic_verification_status text not null default 'unverified' check (
    academic_verification_status in ('unverified', 'pending', 'verified', 'rejected', 'requires_correction')
  ),
  add column if not exists academic_verified_at timestamptz,
  add column if not exists academic_verification_source text,
  add column if not exists academic_verification_notes text;

-- Protect verification columns from client tampering & invalidate on timeline edits
create or replace function public.protect_academic_verification_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Block direct client role attempts (authenticated/anon) to alter verification fields
  if current_setting('role', true) in ('authenticated', 'anon') then
    if new.academic_verification_status is distinct from old.academic_verification_status
       or new.academic_verified_at is distinct from old.academic_verified_at
       or new.academic_verification_source is distinct from old.academic_verification_source
       or new.academic_verification_notes is distinct from old.academic_verification_notes then
      raise exception 'Academic verification fields can only be updated by a trusted server-side verification process.';
    end if;

    -- If a student changes their academic timeline or institution after being verified,
    -- automatically revoke verification until re-verified!
    if old.academic_verification_status = 'verified' and (
      new.current_academic_year is distinct from old.current_academic_year
      or new.course_duration_years is distinct from old.course_duration_years
      or new.degree_type is distinct from old.degree_type
      or new.college_name is distinct from old.college_name
    ) then
      new.academic_verification_status := 'pending';
      new.academic_verified_at := null;
      new.academic_verification_source := null;
      new.academic_verification_notes := 'Timeline changed; re-verification required.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_academic_verification on public.student_profiles;
create trigger trg_protect_academic_verification
  before update on public.student_profiles
  for each row execute function public.protect_academic_verification_fields();

-- 2. Upgrade final-year RLS helper: requires BOTH final-year AND trusted verification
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
      and sp.academic_verification_status = 'verified'
      and sp.academic_verified_at is not null
      and sp.academic_verification_source is not null
  );
$$;

revoke all on function public.is_final_year_student(uuid) from public;
grant execute on function public.is_final_year_student(uuid) to authenticated;

-- 3. Honest record_kind, verification_status & nullable last_verified_at
alter table public.scholarships
  add column if not exists record_kind text not null default 'official_directory' check (
    record_kind in ('official_directory', 'opportunity_listing', 'user_submitted')
  ),
  add column if not exists verification_status text not null default 'directory_reference' check (
    verification_status in ('directory_reference', 'independently_verified', 'unverified', 'stale')
  );
alter table public.scholarships
  alter column last_verified_at drop not null,
  alter column last_verified_at drop default;

update public.scholarships
set record_kind = 'official_directory',
    verification_status = 'directory_reference'
where user_id is null;

update public.scholarships
set record_kind = 'user_submitted',
    verification_status = 'unverified',
    last_verified_at = null
where user_id is not null;

alter table public.opportunities
  add column if not exists record_kind text not null default 'official_directory' check (
    record_kind in ('official_directory', 'opportunity_listing', 'user_submitted')
  ),
  add column if not exists verification_status text not null default 'directory_reference' check (
    verification_status in ('directory_reference', 'independently_verified', 'unverified', 'stale')
  );
alter table public.opportunities
  alter column last_verified_at drop not null,
  alter column last_verified_at drop default;

update public.opportunities
set record_kind = 'official_directory',
    verification_status = 'directory_reference'
where user_id is null;

update public.opportunities
set record_kind = 'user_submitted',
    verification_status = 'unverified',
    last_verified_at = null
where user_id is not null;

alter table public.higher_ed_programs
  add column if not exists record_kind text not null default 'official_directory' check (
    record_kind in ('official_directory', 'opportunity_listing', 'user_submitted')
  ),
  add column if not exists verification_status text not null default 'directory_reference' check (
    verification_status in ('directory_reference', 'independently_verified', 'unverified', 'stale')
  );
alter table public.higher_ed_programs
  alter column last_verified_at drop not null,
  alter column last_verified_at drop default;

update public.higher_ed_programs
set record_kind = 'official_directory',
    verification_status = 'directory_reference'
where user_id is null;

update public.higher_ed_programs
set record_kind = 'user_submitted',
    verification_status = 'unverified',
    last_verified_at = null
where user_id is not null;

-- 4. Replace outdated cycle-specific URLs with evergreen official portals
update public.opportunities
set official_url = 'https://mlh.io/events',
    source_url = 'https://mlh.io/events',
    last_verified_at = timezone('utc', now())
where user_id is null
  and official_url = 'https://mlh.io/seasons/2025/events';

update public.higher_ed_programs
set official_url = 'https://gate.iisc.ac.in/',
    source_url = 'https://gate.iisc.ac.in/',
    last_verified_at = timezone('utc', now())
where user_id is null
  and official_url = 'https://gate2026.iitg.ac.in/';
