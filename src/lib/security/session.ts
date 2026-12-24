import { redirect } from "next/navigation";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";
import {
  deriveStudentDisplayName,
  ensureStudentProfileRow,
} from "@/lib/security/profile";
import type { StudentProfile } from "@/types/database";

export async function requireProfilePageSession(): Promise<{
  userId: string;
  userEmail: string;
  profile: StudentProfile;
}> {
  if (!isServerSupabaseConfigured()) {
    redirect("/login?setup=required");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const ensured = await ensureStudentProfileRow(supabase, user);

  if (ensured.profile) {
    return {
      userId: user.id,
      userEmail: user.email ?? ensured.profile.email ?? "",
      profile: ensured.profile,
    };
  }

  console.error(
    "[STUDENT 360 Session] Could not load or ensure student_profiles row:",
    ensured.error ?? "Unknown error"
  );

  // Honest minimal shell object only if the database could not be reached.
  const now = new Date().toISOString();
  const fallbackProfile: StudentProfile = {
    id: user.id,
    full_name: deriveStudentDisplayName(user),
    email: user.email ?? "",
    profile_image: null,
    phone: null,
    college_name: null,
    course_name: null,
    degree_type: null,
    department: null,
    course_duration_years: null,
    current_academic_year: null,
    expected_graduation_year: null,
    skills: [],
    interests: [],
    career_goals: null,
    onboarding_completed: false,
    created_at: now,
    updated_at: now,
  };

  return {
    userId: user.id,
    userEmail: user.email ?? "",
    profile: fallbackProfile,
  };
}
