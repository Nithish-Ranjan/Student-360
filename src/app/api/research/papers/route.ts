import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { researchSavePaperSchema } from "@/lib/phase3/validation";
import { isMigrationMissingError } from "@/features/phase2/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("research_papers")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json(
          { error: "Run supabase/migrations/0007_phase3_opportunities_higher_ed.sql in Supabase Cloud.", migrationRequired: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Could not load saved papers." }, { status: 500 });
    }
    return NextResponse.json({ papers: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const raw = await request.json().catch(() => null);
    const parsed = researchSavePaperSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid paper metadata." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("research_papers")
      .upsert(
        {
          user_id: user.id,
          ...parsed.data,
          retrieved_at: new Date().toISOString(),
        },
        { onConflict: "user_id,source_provider,external_id" }
      )
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Could not save paper." }, { status: 500 });
    }
    return NextResponse.json({ paper: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
