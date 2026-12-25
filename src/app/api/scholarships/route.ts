import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import { evaluateScholarshipEligibility } from "@/lib/phase3/eligibility";
import { scholarshipCreateSchema } from "@/lib/phase3/validation";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type { Scholarship } from "@/types/phase3";

export async function GET(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const gpaRaw = searchParams.get("gpa");
    const gpaVal =
      gpaRaw !== null && gpaRaw.trim() !== "" && !Number.isNaN(Number(gpaRaw))
        ? Math.min(100, Math.max(0, Number(gpaRaw)))
        : null;

    const [ensured, listRes] = await Promise.all([
      ensureStudentProfileRow(supabase, user),
      supabase
        .from("scholarships")
        .select("*")
        .or(`user_id.is.null,user_id.eq.${user.id}`)
        .order("deadline_date", { ascending: true, nullsFirst: false })
        .order("name", { ascending: true }),
    ]);

    if (listRes.error) {
      if (isMigrationMissingError(listRes.error)) {
        return NextResponse.json(
          {
            error: "Run supabase/migrations/0007_phase3_opportunities_higher_ed.sql in Supabase Cloud.",
            migrationRequired: true,
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Could not load scholarships." }, { status: 500 });
    }

    const profile = ensured.profile;
    const scholarships = ((listRes.data ?? []) as Scholarship[]).map((s) => ({
      ...s,
      eligibility: profile
        ? evaluateScholarshipEligibility(profile, s, gpaVal)
        : {
            status: "unknown" as const,
            reasons: ["Complete your student profile to evaluate eligibility."],
            missingInfo: ["Profile details unavailable."],
          },
    }));

    return NextResponse.json({ scholarships });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const raw = await request.json().catch(() => null);
    const parsed = scholarshipCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid scholarship details." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from("scholarships")
      .insert({
        user_id: user.id,
        ...parsed.data,
        source_name: parsed.data.source_name || parsed.data.provider,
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
      return NextResponse.json({ error: "Could not save scholarship." }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Could not save scholarship." }, { status: 500 });
    }

    return NextResponse.json(
      {
        scholarship: data,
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
