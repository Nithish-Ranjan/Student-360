import { redirect } from "next/navigation";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";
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

  const { data: existingProfile } = await supabase
    .from("student_profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (existingProfile) {
    return {
      userId: user.id,
      userEmail: user.email ?? existingProfile.email ?? "",
      profile: existingProfile as StudentProfile,
    };
  }

  // Fallback object if trigger has not yet populated a row
  const derivedName =
    (typeof user.user_metadata?.full_name === "string" &&
      user.user_metadata.full_name.trim()) ||
    user.email?.split("@")[0] ||
    "Student";

  const now = new Date().toISOString();
  const fallbackProfile: StudentProfile = {
    id: user.id,
    full_name: derivedName,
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
