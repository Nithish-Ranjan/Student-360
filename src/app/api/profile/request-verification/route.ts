import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import { createAdminClient, isAdminSupabaseConfigured } from "@/lib/supabase/admin";
import { isInstitutionalVerifierConfigured } from "@/lib/phase3/verification-provider";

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
    const providerConfigured = isInstitutionalVerifierConfigured();
    const noteText = providerConfigured
      ? "Submitted by student. Awaiting signed institutional verifier decision."
      : "Submitted by student. External institutional verifier is not configured yet; request remains Pending.";

    const { error } = await admin
      .from("student_profiles")
      .update({
        academic_verification_status: "pending",
        academic_verified_at: null,
        academic_verification_source: null,
        academic_verification_reference: null,
        academic_verification_notes: noteText,
      })
      .eq("id", user.id);

    if (error) {
      return NextResponse.json(
        { error: "Could not submit verification request. Ensure migrations 0008 and 0009 are applied." },
        { status: 500 }
      );
    }

    await admin.from("academic_verification_audit_log").insert({
      user_id: user.id,
      previous_status: profile.academic_verification_status ?? "unverified",
      new_status: "pending",
      verification_source: "student_request",
      verification_reference: null,
      verified_snapshot: {
        email: profile.email,
        college_name: profile.college_name,
        degree_type: profile.degree_type,
        course_duration_years: profile.course_duration_years,
        current_academic_year: profile.current_academic_year,
        expected_graduation_year: profile.expected_graduation_year,
      },
      notes: noteText,
    });

    return NextResponse.json({
      status: "pending",
      providerConfigured,
      message: providerConfigured
        ? "Verification request recorded as Pending. Higher Education unlocks only after a signed institutional verifier confirms your details."
        : "Verification request recorded as Pending. No external institutional verifier is configured yet, so Higher Education remains locked.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
