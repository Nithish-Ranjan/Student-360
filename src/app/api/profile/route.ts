import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { profileUpdateSchema } from "@/features/profile/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("student_profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Unable to load your profile." },
        { status: 404 }
      );
    }

    return NextResponse.json({ profile: data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const rawBody: unknown = await request.json();

    // Never trust a client-provided id or email field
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

    const { error: updateError } = await supabase
      .from("student_profiles")
      .update(parsed.data)
      .eq("id", user.id);

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to save profile changes." },
        { status: 500 }
      );
    }

    // Re-read to verify persisted state
    const { data: verified, error: readError } = await supabase
      .from("student_profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (readError || !verified) {
      return NextResponse.json(
        { error: "Profile update could not be verified." },
        { status: 500 }
      );
    }

    return NextResponse.json({ profile: verified, verified: true });
  } catch (error) {
    return handleApiError(error);
  }
}
