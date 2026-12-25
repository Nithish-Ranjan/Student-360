import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import { computeOpportunityRelevance } from "@/lib/phase3/eligibility";
import { opportunityCreateSchema } from "@/lib/phase3/validation";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type { ResumeContent } from "@/types/phase2";
import type { Opportunity } from "@/types/phase3";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();

    const [ensured, resumeRes, listRes] = await Promise.all([
      ensureStudentProfileRow(supabase, user),
      supabase
        .from("resumes")
        .select("content")
        .eq("user_id", user.id)
        .order("is_primary", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("opportunities")
        .select("*")
        .or(`user_id.is.null,user_id.eq.${user.id}`)
        .order("deadline_date", { ascending: true, nullsFirst: false })
        .order("title", { ascending: true }),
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
      return NextResponse.json({ error: "Could not load opportunities." }, { status: 500 });
    }

    const resumeContent = (resumeRes.data?.content as ResumeContent | null) ?? null;
    const skillPool = Array.from(
      new Set([
        ...(ensured.profile?.skills ?? []),
        ...(resumeContent?.technical_skills ?? []),
        ...(resumeContent?.soft_skills ?? []),
      ])
    );
    const interests = ensured.profile?.interests ?? [];

    const opportunities = ((listRes.data ?? []) as Opportunity[]).map((op) => ({
      ...op,
      relevance: computeOpportunityRelevance(
        skillPool,
        op.required_skills ?? [],
        interests,
        `${op.title} ${op.organization} ${op.description}`
      ),
    }));

    return NextResponse.json({ opportunities });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const raw = await request.json().catch(() => null);
    const parsed = opportunityCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid opportunity details." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from("opportunities")
      .insert({
        user_id: user.id,
        ...parsed.data,
        source_name: parsed.data.source_name || parsed.data.organization,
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
      return NextResponse.json({ error: "Could not save opportunity." }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Could not save opportunity." }, { status: 500 });
    }

    return NextResponse.json(
      {
        opportunity: data,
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
