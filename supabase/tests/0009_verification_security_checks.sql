-- ============================================================================
-- STUDENT 360 — Reproducible SQL Security Verification Tests (Migration 0009)
-- File: supabase/tests/0009_verification_security_checks.sql
--
-- Run inside Supabase Cloud SQL Editor (wrapped in a transaction that ROLLS BACK
-- so NO test users or demo rows persist!).
--
-- Tests all 6 required scenarios:
--   1. Unverified final-year student -> is_final_year_student = FALSE, 0 Higher Ed rows
--   2. Pending final-year student    -> is_final_year_student = FALSE, 0 Higher Ed rows
--   3. Verified final-year student   -> is_final_year_student = TRUE, sees Higher Ed rows
--   4. Verified non-final-year       -> is_final_year_student = FALSE, 0 Higher Ed rows
--   5. Cross-user UUID query         -> is_final_year_student(other_id) = FALSE
--   6. Client tampering blocked      -> UPDATE verification status raises exception
-- ============================================================================

begin;

-- Setup temporary auth users & profiles (rolled back at end)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000000001', 'test-unverified@example.invalid'),
  ('00000000-0000-0000-0000-000000000002', 'test-pending@example.invalid'),
  ('00000000-0000-0000-0000-000000000003', 'test-verified-final@example.invalid'),
  ('00000000-0000-0000-0000-000000000004', 'test-verified-junior@example.invalid')
on conflict (id) do nothing;

insert into public.student_profiles (
  id, full_name, email, college_name, degree_type,
  course_duration_years, current_academic_year,
  academic_verification_status, academic_verified_at, academic_verification_source, academic_verification_reference
) values
  ('00000000-0000-0000-0000-000000000001', 'Test 1', 'test-unverified@example.invalid', 'Test Univ', 'Bachelor''s (B.Tech / B.E.)', 4, 4, 'unverified', null, null, null),
  ('00000000-0000-0000-0000-000000000002', 'Test 2', 'test-pending@example.invalid', 'Test Univ', 'Bachelor''s (B.Tech / B.E.)', 4, 4, 'pending', null, null, null),
  ('00000000-0000-0000-0000-000000000003', 'Test 3', 'test-verified-final@example.invalid', 'Test Univ', 'Bachelor''s (B.Tech / B.E.)', 4, 4, 'verified', now(), 'institutional_sso', 'REF-TEST-003'),
  ('00000000-0000-0000-0000-000000000004', 'Test 4', 'test-verified-junior@example.invalid', 'Test Univ', 'Bachelor''s (B.Tech / B.E.)', 4, 2, 'verified', now(), 'institutional_sso', 'REF-TEST-004')
on conflict (id) do update set
  course_duration_years = excluded.course_duration_years,
  current_academic_year = excluded.current_academic_year,
  academic_verification_status = excluded.academic_verification_status,
  academic_verified_at = excluded.academic_verified_at,
  academic_verification_source = excluded.academic_verification_source,
  academic_verification_reference = excluded.academic_verification_reference;

-- Scenario 1: Unverified final-year student
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
declare v_ok boolean; v_cnt int;
begin
  v_ok := public.is_final_year_student('00000000-0000-0000-0000-000000000001');
  select count(*) into v_cnt from public.higher_ed_programs;
  assert v_ok = false, 'FAIL #1: unverified final-year must be false';
  assert v_cnt = 0, 'FAIL #1: unverified final-year must see 0 higher_ed_programs rows';
end $$;

-- Scenario 2: Pending final-year student
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
do $$
declare v_ok boolean; v_cnt int;
begin
  v_ok := public.is_final_year_student('00000000-0000-0000-0000-000000000002');
  select count(*) into v_cnt from public.higher_ed_programs;
  assert v_ok = false, 'FAIL #2: pending student must be false';
  assert v_cnt = 0, 'FAIL #2: pending student must see 0 higher_ed_programs rows';
end $$;

-- Scenario 3: Verified final-year student
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
do $$
declare v_ok boolean; v_cnt int;
begin
  v_ok := public.is_final_year_student('00000000-0000-0000-0000-000000000003');
  select count(*) into v_cnt from public.higher_ed_programs;
  assert v_ok = true, 'FAIL #3: verified final-year must be true';
  assert v_cnt > 0, 'FAIL #3: verified final-year should read higher_ed_programs';
end $$;

-- Scenario 4: Verified non-final-year student
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
do $$
declare v_ok boolean; v_cnt int;
begin
  v_ok := public.is_final_year_student('00000000-0000-0000-0000-000000000004');
  select count(*) into v_cnt from public.higher_ed_programs;
  assert v_ok = false, 'FAIL #4: verified junior must be false';
  assert v_cnt = 0, 'FAIL #4: verified junior must see 0 higher_ed_programs rows';
end $$;

-- Scenario 5: Cross-user UUID query (user 1 probing verified user 3!)
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
do $$
declare v_ok boolean;
begin
  v_ok := public.is_final_year_student('00000000-0000-0000-0000-000000000003');
  assert v_ok = false, 'FAIL #5: cross-user eligibility query MUST return false!';
end $$;

-- Scenario 6: Client tampering attempt blocked by trigger
do $$
declare v_blocked boolean := false;
begin
  begin
    update public.student_profiles
    set academic_verification_status = 'verified'
    where id = '00000000-0000-0000-0000-000000000001';
  exception when others then
    v_blocked := true;
  end;
  assert v_blocked = true, 'FAIL #6: client must NOT update academic_verification_status!';
end $$;

-- Clean rollback — leaves production database completely untouched
rollback;
select 'ALL 6 SQL SECURITY ASSERTIONS PASSED (rolled back cleanly)' as result;
