-- ============================================================================
-- STUDENT 360 — Phase 3 Verification & Privacy Hardening Migration
-- File: supabase/migrations/0009_phase3_verification_hardening.sql
--
-- Non-destructive extension of migrations 0007 and 0008.
-- Fixes:
--   1. Fixes privacy leak in public.is_final_year_student(p_user_id uuid):
--      authenticated callers can ONLY evaluate auth.uid() (passing another
--      student's UUID strictly returns FALSE). Service-role retains full access.
--   2. Adds academic_verification_reference & immutable
--      public.academic_verification_audit_log table for trusted institutional
--      verification outcomes & timeline-change revocations.
--   3. Protects academic_verification_reference from client updates and
--      auto-logs revocation when a verified student edits timeline details.
-- ============================================================================

-- 1. Add verification reference column on student_profiles
alter table public.student_profiles
  add column if not exists academic_verification_reference text;

-- 2. Immutable institutional verification audit log (server-only writes!)
create table if not exists public.academic_verification_audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  previous_status text not null,
  new_status text not null check (
    new_status in ('unverified', 'pending', 'verified', 'rejected', 'requires_correction')
  ),
  verification_source text,
  verification_reference text,
  verified_snapshot jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_academic_verif_audit_user_created
  on public.academic_verification_audit_log (user_id, created_at desc);

alter table public.academic_verification_audit_log enable row level security;
alter table public.academic_verification_audit_log force row level security;

-- Students can read ONLY their own verification history; zero client write policies!
drop policy if exists "academic_verif_audit_select_own" on public.academic_verification_audit_log;
create policy "academic_verif_audit_select_own" on public.academic_verification_audit_log
  for select to authenticated using (auth.uid() = user_id);

-- 3. Hardened BEFORE UPDATE trigger protecting all verification columns
--    and logging revocation when verified academic details change.
create or replace function public.protect_academic_verification_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('role', true) in ('authenticated', 'anon') then
    if new.academic_verification_status is distinct from old.academic_verification_status
       or new.academic_verified_at is distinct from old.academic_verified_at
       or new.academic_verification_source is distinct from old.academic_verification_source
       or new.academic_verification_reference is distinct from old.academic_verification_reference
       or new.academic_verification_notes is distinct from old.academic_verification_notes then
      raise exception 'Academic verification fields can only be updated by a trusted server-side verification process.';
    end if;

    if old.academic_verification_status = 'verified' and (
      new.current_academic_year is distinct from old.current_academic_year
      or new.course_duration_years is distinct from old.course_duration_years
      or new.degree_type is distinct from old.degree_type
      or new.college_name is distinct from old.college_name
    ) then
      new.academic_verification_status := 'pending';
      new.academic_verified_at := null;
      new.academic_verification_source := null;
      new.academic_verification_reference := null;
      new.academic_verification_notes := 'Academic timeline modified by student; previous verification revoked.';

      insert into public.academic_verification_audit_log (
        user_id,
        previous_status,
        new_status,
        verification_source,
        verification_reference,
        verified_snapshot,
        notes
      ) values (
        new.id,
        old.academic_verification_status,
        'pending',
        'student_timeline_change_auto_revoke',
        old.academic_verification_reference,
        jsonb_build_object(
          'college_name', new.college_name,
          'degree_type', new.degree_type,
          'course_duration_years', new.course_duration_years,
          'current_academic_year', new.current_academic_year,
          'expected_graduation_year', new.expected_graduation_year
        ),
        'Verification automatically revoked after student edited academic details.'
      );
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_academic_verification on public.student_profiles;
create trigger trg_protect_academic_verification
  before update on public.student_profiles
  for each row execute function public.protect_academic_verification_fields();

-- 4. Privacy-safe final-year check: authenticated users can ONLY check auth.uid()!
--    Passing another student's UUID strictly returns FALSE.
create or replace function public.is_final_year_student(p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role text := coalesce(current_setting('role', true), '');
  v_caller uuid := auth.uid();
begin
  -- Deny cross-user inspection for any non-service-role caller
  if v_role <> 'service_role' then
    if v_caller is null or p_user_id is distinct from v_caller then
      return false;
    end if;
  end if;

  return exists (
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
end;
$$;

revoke all on function public.is_final_year_student(uuid) from public;
revoke all on function public.is_final_year_student(uuid) from anon;
grant execute on function public.is_final_year_student(uuid) to authenticated, service_role;
