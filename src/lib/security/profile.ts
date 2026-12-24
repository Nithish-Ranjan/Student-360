import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { StudentProfile } from "@/types/database";

export function deriveStudentDisplayName(user: Pick<User, "email" | "user_metadata">): string {
  const rawMetaName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  if (rawMetaName.length > 0) {
    return rawMetaName.slice(0, 120);
  }
  const emailPrefix = user.email?.split("@")[0]?.trim() ?? "";
  if (emailPrefix.length > 0) {
    return emailPrefix.slice(0, 120);
  }
  return "Student";
}

export interface EnsureProfileResult {
  profile: StudentProfile | null;
  created: boolean;
  error: string | null;
}

/**
 * Ensures the authenticated user always has a persisted row in public.student_profiles.
 * Guards against cases where the auth.users trigger was not present or failed during signup.
 */
export async function ensureStudentProfileRow(
  supabase: SupabaseClient,
  user: Pick<User, "id" | "email" | "user_metadata">
): Promise<EnsureProfileResult> {
  const { data: existing, error: selectError } = await supabase
    .from("student_profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (selectError) {
    return {
      profile: null,
      created: false,
      error: selectError.message,
    };
  }

  if (existing) {
    return {
      profile: existing as StudentProfile,
      created: false,
      error: null,
    };
  }

  const derivedName = deriveStudentDisplayName(user);
  const { data: inserted, error: insertError } = await supabase
    .from("student_profiles")
    .upsert(
      {
        id: user.id,
        full_name: derivedName,
        email: user.email ?? "",
      },
      { onConflict: "id", ignoreDuplicates: true }
    )
    .select("*")
    .maybeSingle();

  if (insertError) {
    return {
      profile: null,
      created: false,
      error: insertError.message,
    };
  }

  if (inserted) {
    return {
      profile: inserted as StudentProfile,
      created: true,
      error: null,
    };
  }

  // If ignoreDuplicates skipped because another concurrent request inserted the row, re-read it.
  const { data: refetched, error: refetchError } = await supabase
    .from("student_profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (refetchError || !refetched) {
    return {
      profile: null,
      created: false,
      error: refetchError?.message ?? "Profile row could not be created or verified.",
    };
  }

  return {
    profile: refetched as StudentProfile,
    created: false,
    error: null,
  };
}

/**
 * Translates common Postgres/Supabase errors into honest, user-friendly messages.
 */
export function formatProfileDatabaseError(error: { code?: string; message?: string } | null): string {
  if (!error) return "Failed to save profile changes.";
  const msg = (error.message ?? "").toLowerCase();

  if (error.code === "23514" || msg.includes("valid_academic_year_within_duration")) {
    if (msg.includes("valid_academic_year_within_duration")) {
      return "Current academic year cannot exceed your course duration.";
    }
    if (msg.includes("course_duration_years")) {
      return "Course duration must be between 1 and 8 years.";
    }
    if (msg.includes("current_academic_year")) {
      return "Current academic year must be between 1 and 8.";
    }
    if (msg.includes("expected_graduation_year")) {
      return "Expected graduation year must be between 2000 and 2100.";
    }
    if (msg.includes("full_name")) {
      return "Full name must be between 1 and 120 characters.";
    }
    return "One or more profile fields did not satisfy database constraints.";
  }

  if (error.code === "42501" || msg.includes("row-level security")) {
    return "You do not have permission to modify this profile. Please sign in again.";
  }

  if (error.code === "22P02") {
    return "One or more profile values had an invalid format.";
  }

  return "Failed to save profile changes to Supabase.";
}

/**
 * Verifies that persisted database fields match the submitted update payload.
 */
export function verifyProfileFieldsMatch(
  submitted: Record<string, unknown>,
  persisted: Record<string, unknown>
): string[] {
  const mismatches: string[] = [];

  for (const [key, expected] of Object.entries(submitted)) {
    if (expected === undefined) continue;
    const actual = persisted[key];

    if (Array.isArray(expected)) {
      const actualArr = Array.isArray(actual) ? actual : [];
      const same =
        expected.length === actualArr.length &&
        expected.every((val, idx) => String(val) === String(actualArr[idx]));
      if (!same) mismatches.push(key);
      continue;
    }

    if (expected === null) {
      if (actual !== null && actual !== undefined) mismatches.push(key);
      continue;
    }

    if (String(actual ?? "") !== String(expected)) {
      mismatches.push(key);
    }
  }

  return mismatches;
}
