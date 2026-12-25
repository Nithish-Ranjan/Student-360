import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user, supabase } = await requireAuthenticatedUser();
    const { error } = await supabase
      .from("opportunity_applications")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: "Could not remove tracked opportunity." }, { status: 500 });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
