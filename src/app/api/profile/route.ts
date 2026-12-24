import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  ensureStudentProfileRow,
  formatProfileDatabaseError,
  verifyProfileFieldsMatch,
} from "@/lib/security/profile";
import { profileUpdateSchema } from "@/features/profile/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const ensured = await ensureStudentProfileRow(supabase, user);

    if (!ensured.profile) {
      return NextResponse.json(
        { error: ensured.error ?? "Unable to load your profile." },
        { status: 500 }
      );
    }

    return NextResponse.json({ profile: ensured.profile });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    // Never trust a client-provided id, email, or password field
    const parsed = profileUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Invalid profile data.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const updatePayload = parsed.data;
    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json(
        { error: "No permitted profile fields were provided to update." },
        { status: 400 }
      );
    }

    // Guarantee the row exists before updating (prevents silent 0-row PostgREST updates).
    const ensured = await ensureStudentProfileRow(supabase, user);
    if (!ensured.profile) {
      console.error("[Profile PATCH] ensureStudentProfileRow failed:", ensured.error);
      return NextResponse.json(
        { error: formatProfileDatabaseError({ message: ensured.error ?? "" }) },
        { status: 500 }
      );
    }

    // Validate academic year against existing course duration for partial updates.
    const nextYear =
      updatePayload.current_academic_year !== undefined
        ? updatePayload.current_academic_year
        : ensured.profile.current_academic_year;
    const nextDuration =
      updatePayload.course_duration_years !== undefined
        ? updatePayload.course_duration_years
        : ensured.profile.course_duration_years;

    if (nextYear != null && nextDuration != null && nextYear > nextDuration) {
      return NextResponse.json(
        {
          error: `Current academic year (Year ${nextYear}) cannot exceed course duration (${nextDuration} ${nextDuration === 1 ? "year" : "years"}).`,
          issues: [
            {
              path: ["current_academic_year"],
              message: `Cannot exceed your ${nextDuration}-year course duration.`,
            },
          ],
        },
        { status: 400 }
      );
    }

    const { error: updateError } = await supabase
      .from("student_profiles")
      .update(updatePayload)
      .eq("id", user.id);

    if (updateError) {
      console.error("[Profile PATCH] update failed:", updateError.code, updateError.message);
      return NextResponse.json(
        { error: formatProfileDatabaseError(updateError) },
        { status: updateError.code === "23514" || updateError.code === "22P02" ? 400 : 500 }
      );
    }

    // Re-read from Supabase to verify persisted state and confirm exact values.
    const { data: verified, error: readError } = await supabase
      .from("student_profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (readError || !verified) {
      return NextResponse.json(
        { error: "Profile update could not be verified in Supabase.", verified: false },
        { status: 500 }
      );
    }

    const mismatches = verifyProfileFieldsMatch(
      updatePayload as Record<string, unknown>,
      verified as Record<string, unknown>
    );
    if (mismatches.length > 0) {
      console.error("[Profile PATCH] verification mismatch on fields:", mismatches.join(", "));
      return NextResponse.json(
        {
          error: "Saved profile values did not match the requested update.",
          verified: false,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      profile: verified,
      verified: true,
      message: "Your profile changes have been saved and verified in Supabase.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
