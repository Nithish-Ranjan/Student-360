import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import { createAdminClient, isAdminSupabaseConfigured } from "@/lib/supabase/admin";

/**
 * Allows a student to submit their academic timeline for trusted external verification.
 * Sets status strictly to 'pending' — NEVER 'verified'!
 * Uses the server-only service-role client because the PostgreSQL trigger
 * blocks direct client edits to academic_verification_* columns.
 */
export async function POST() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const ensured = await ensureStudentProfileRow(supabase, user);
    const profile = ensured.profile;

    if (!profile) {
      return NextResponse.json({ error: "Profile not found." }, { status: 404 });
    }

    if (
      !profile.college_name ||
      !profile.degree_type ||
      profile.course_duration_years === null ||
      profile.current_academic_year === null
    ) {
      return NextResponse.json(
        {
          error:
            "Complete your institution, degree type, course duration, and current academic year in My Profile before requesting verification.",
        },
        { status: 400 }
      );
    }

    if (profile.academic_verification_status === "verified") {
      return NextResponse.json({
        status: "verified",
        message: "Your academic profile is already verified.",
      });
    }

    if (!isAdminSupabaseConfigured()) {
      return NextResponse.json(
        {
          error:
            "Server-side verification storage is not configured (SUPABASE_SERVICE_ROLE_KEY required). Your self-reported details remain unverified.",
        },
        { status: 503 }
      );
    }

    const admin = createAdminClient();
    const { error } = await admin
      .from("student_profiles")
      .update({
        academic_verification_status: "pending",
        academic_verified_at: null,
        academic_verification_source: null,
        academic_verification_notes:
          "Submitted by student. Awaiting external institutional verification (no self-approval permitted).",
      })
      .eq("id", user.id);

    if (error) {
      return NextResponse.json(
        { error: "Could not submit verification request. Ensure migration 0008 is applied." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "pending",
      message:
        "Verification request recorded as Pending. Higher Education stays locked until a trusted external institutional verifier confirms your final-year status.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
