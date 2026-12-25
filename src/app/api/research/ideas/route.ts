import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { researchIdeaCreateSchema } from "@/lib/phase3/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("research_ideas")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });
    if (error) {
      return NextResponse.json({ error: "Could not load research ideas." }, { status: 500 });
    }
    return NextResponse.json({ ideas: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const raw = await request.json().catch(() => null);
    const parsed = researchIdeaCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid research idea." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("research_ideas")
      .insert({ user_id: user.id, ...parsed.data })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Could not save research idea." }, { status: 500 });
    }
    return NextResponse.json({ idea: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
