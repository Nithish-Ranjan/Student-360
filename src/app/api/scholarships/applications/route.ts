import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { scholarshipAppUpsertSchema } from "@/lib/phase3/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("scholarship_applications")
      .select("*, scholarship:scholarships(*)")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });
    if (error) {
      return NextResponse.json({ error: "Could not load scholarship applications." }, { status: 500 });
    }
    return NextResponse.json({ applications: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const raw = await request.json().catch(() => null);
    const parsed = scholarshipAppUpsertSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid application data." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("scholarship_applications")
      .upsert(
        {
          user_id: user.id,
          scholarship_id: parsed.data.scholarship_id,
          status: parsed.data.status,
          deadline_date: parsed.data.deadline_date ?? null,
          ...(parsed.data.document_checklist
            ? { document_checklist: parsed.data.document_checklist }
            : {}),
          notes: parsed.data.notes ?? null,
          submitted_at: parsed.data.submitted_at ?? null,
          outcome_notes: parsed.data.outcome_notes ?? null,
        },
        { onConflict: "user_id,scholarship_id" }
      )
      .select("*, scholarship:scholarships(*)")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Could not save scholarship application." }, { status: 500 });
    }

    return NextResponse.json({ application: data, verified: true });
  } catch (error) {
    return handleApiError(error);
  }
}
