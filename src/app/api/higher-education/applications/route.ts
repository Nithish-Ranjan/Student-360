import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import { checkHigherEducationEligibility } from "@/lib/phase3/eligibility";
import { higherEdAppUpsertSchema } from "@/lib/phase3/validation";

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
      .from("higher_ed_applications")
      .select("*, program:higher_ed_programs(*)")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: "Could not load Higher Education applications." }, { status: 500 });
    }
    return NextResponse.json({ applications: data ?? [], eligibility });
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
    const parsed = higherEdAppUpsertSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid application data." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("higher_ed_applications")
      .upsert(
        {
          user_id: user.id,
          ...parsed.data,
          exam_plan: parsed.data.exam_plan ?? null,
          target_exam_date: parsed.data.target_exam_date ?? null,
          deadline_date: parsed.data.deadline_date ?? null,
          notes: parsed.data.notes ?? null,
        },
        { onConflict: "user_id,program_id" }
      )
      .select("*, program:higher_ed_programs(*)")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Could not save application." }, { status: 500 });
    }
    return NextResponse.json({ application: data, verified: true });
  } catch (error) {
    return handleApiError(error);
  }
}
