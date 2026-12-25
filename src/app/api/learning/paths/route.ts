import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  isMigrationMissingError,
  learningPathCreateSchema,
} from "@/features/phase2/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("learning_paths")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json({ error: "Phase 2 migration required.", migrationRequired: true }, { status: 503 });
      }
      return NextResponse.json({ error: "Unable to load learning paths." }, { status: 500 });
    }

    return NextResponse.json({ paths: data ?? [] });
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

    const parsed = learningPathCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid learning path." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("learning_paths")
      .insert({ user_id: user.id, ...parsed.data })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Failed to create learning path." }, { status: 500 });
    }
    return NextResponse.json({ path: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
