import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import { checkHigherEducationEligibility } from "@/lib/phase3/eligibility";
import { higherEdProgramCreateSchema } from "@/lib/phase3/validation";
import { isMigrationMissingError } from "@/features/phase2/validation";

/**
 * STRICT FINAL-YEAR ACCESS CONTROL:
 * Always verifies trusted student_profiles row server-side (never client params).
 * Database RLS enforces public.is_final_year_student(auth.uid()) as defense in depth.
 */
export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const ensured = await ensureStudentProfileRow(supabase, user);
    const eligibility = checkHigherEducationEligibility(ensured.profile);

    if (!eligibility.unlocked) {
      return NextResponse.json(
        { error: eligibility.reason, locked: true, eligibility },
        { status: 403 }
      );
    }

    const { data, error } = await supabase
      .from("higher_ed_programs")
      .select("*")
      .or(`user_id.is.null,user_id.eq.${user.id}`)
      .order("entry_type", { ascending: true })
      .order("name", { ascending: true });

    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json(
          { error: "Run supabase/migrations/0007_phase3_opportunities_higher_ed.sql in Supabase Cloud.", migrationRequired: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Could not load programmes." }, { status: 500 });
    }

    return NextResponse.json({ programs: data ?? [], eligibility });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const ensured = await ensureStudentProfileRow(supabase, user);
    const eligibility = checkHigherEducationEligibility(ensured.profile);

    if (!eligibility.unlocked) {
      return NextResponse.json(
        { error: eligibility.reason, locked: true, eligibility },
        { status: 403 }
      );
    }

    const raw = await request.json().catch(() => null);
    const parsed = higherEdProgramCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid programme details." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from("higher_ed_programs")
      .insert({
        user_id: user.id,
        ...parsed.data,
        source_name: parsed.data.source_name || parsed.data.institution,
        source_url: parsed.data.official_url,
        record_kind: "user_submitted",
        verification_status: "unverified",
        retrieved_at: now,
        last_verified_at: null,
      })
      .select("*")
      .single();

    if (error) {
      const msg = (error.message ?? "").toLowerCase();
      if (
        error.code === "PGRST204" ||
        error.code === "42703" ||
        isMigrationMissingError(error) ||
        msg.includes("column") ||
        msg.includes("schema cache")
      ) {
        return NextResponse.json(
          {
            error:
              "Database schema is outdated. Apply supabase/migrations/0007_phase3_opportunities_higher_ed.sql, 0008_phase3_final_review_corrections.sql, and 0009_phase3_verification_hardening.sql in order.",
            migrationRequired: true,
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Could not save programme." }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Could not save programme." }, { status: 500 });
    }
    return NextResponse.json(
      {
        program: data,
        saved: true,
        verified: false,
        recordKind: "user_submitted",
        verificationStatus: "unverified",
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
