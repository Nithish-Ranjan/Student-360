import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import {
  isMigrationMissingError,
  resumeCreateSchema,
} from "@/features/phase2/validation";
import { buildInitialResumeContent } from "@/features/career/resume-helpers";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("resumes")
      .select("*")
      .eq("user_id", user.id)
      .order("is_primary", { ascending: false })
      .order("updated_at", { ascending: false });

    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json(
          { error: "Phase 2 database migration has not been applied yet. Run supabase/migrations/0003_phase2_growth_ecosystem.sql in Supabase Cloud.", migrationRequired: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Unable to load resumes." }, { status: 500 });
    }

    return NextResponse.json({ resumes: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = resumeCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid resume payload." },
        { status: 400 }
      );
    }

    let content = parsed.data.content;
    if (!content) {
      const ensured = await ensureStudentProfileRow(supabase, user);
      content = buildInitialResumeContent(ensured.profile);
    }

    if (parsed.data.is_primary) {
      await supabase
        .from("resumes")
        .update({ is_primary: false })
        .eq("user_id", user.id);
    }

    const { data, error } = await supabase
      .from("resumes")
      .insert({
        user_id: user.id,
        title: parsed.data.title,
        template: parsed.data.template,
        is_primary: parsed.data.is_primary ?? false,
        content,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json(
          { error: "Phase 2 database migration required. Run 0003_phase2_growth_ecosystem.sql in Supabase Cloud.", migrationRequired: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Failed to create resume." }, { status: 500 });
    }

    return NextResponse.json({ resume: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
