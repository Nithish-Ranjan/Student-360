import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import { checkHigherEducationEligibility } from "@/lib/phase3/eligibility";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user, supabase } = await requireAuthenticatedUser();
    const ensured = await ensureStudentProfileRow(supabase, user);
    const eligibility = checkHigherEducationEligibility(ensured.profile);

    if (!eligibility.unlocked) {
      return NextResponse.json(
        { error: eligibility.reason, locked: true, eligibility },
        { status: 403 }
      );
    }

    const { error } = await supabase
      .from("higher_ed_applications")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: "Could not remove saved programme." }, { status: 500 });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
