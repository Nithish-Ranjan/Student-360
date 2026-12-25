import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { researchCollectionCreateSchema } from "@/lib/phase3/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("research_collections")
      .select("*")
      .eq("user_id", user.id)
      .order("name", { ascending: true });
    if (error) {
      return NextResponse.json({ error: "Could not load collections." }, { status: 500 });
    }
    return NextResponse.json({ collections: data ?? [] });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const raw = await request.json().catch(() => null);
    const parsed = researchCollectionCreateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid collection name." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("research_collections")
      .insert({ user_id: user.id, ...parsed.data })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.code === "23505" ? "A collection with that name already exists." : "Could not create collection." },
        { status: error?.code === "23505" ? 409 : 500 }
      );
    }
    return NextResponse.json({ collection: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
