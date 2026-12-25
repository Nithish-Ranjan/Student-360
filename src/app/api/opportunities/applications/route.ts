import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { opportunityAppUpsertSchema } from "@/lib/phase3/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("opportunity_applications")
      .select("*, opportunity:opportunities(*)")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });
    if (error) {
      return NextResponse.json({ error: "Could not load tracked opportunities." }, { status: 500 });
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
    const parsed = opportunityAppUpsertSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid tracker data." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("opportunity_applications")
      .upsert(
        {
          user_id: user.id,
          ...parsed.data,
          deadline_date: parsed.data.deadline_date ?? null,
          applied_at: parsed.data.applied_at ?? null,
          follow_up_date: parsed.data.follow_up_date ?? null,
          notes: parsed.data.notes ?? null,
        },
        { onConflict: "user_id,opportunity_id" }
      )
      .select("*, opportunity:opportunities(*)")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Could not update tracked opportunity." }, { status: 500 });
    }
    return NextResponse.json({ application: data, verified: true });
  } catch (error) {
    return handleApiError(error);
  }
}
