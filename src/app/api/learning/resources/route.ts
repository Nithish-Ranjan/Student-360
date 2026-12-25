import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  isMigrationMissingError,
  learningResourceCreateSchema,
} from "@/features/phase2/validation";

export async function GET(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category")?.trim();
    const difficulty = searchParams.get("difficulty")?.trim();
    const query = searchParams.get("q")?.trim().toLowerCase();

    let dbQuery = supabase
      .from("learning_resources")
      .select("*")
      .or(`user_id.is.null,user_id.eq.${user.id}`)
      .order("is_verified", { ascending: false })
      .order("title", { ascending: true });

    if (category && category !== "all") {
      dbQuery = dbQuery.eq("category", category);
    }
    if (difficulty && difficulty !== "all") {
      dbQuery = dbQuery.eq("difficulty", difficulty);
    }

    const { data, error } = await dbQuery;
    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json(
          { error: "Run 0003_phase2_growth_ecosystem.sql in Supabase Cloud.", migrationRequired: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Unable to load resources." }, { status: 500 });
    }

    const rows = (data ?? []).filter((r) => {
      if (!query) return true;
      const hay = `${r.title} ${r.provider} ${r.description ?? ""} ${(r.skill_tags ?? []).join(" ")}`.toLowerCase();
      return hay.includes(query);
    });

    return NextResponse.json({ resources: rows });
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

    const parsed = learningResourceCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid resource details." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("learning_resources")
      .insert({
        user_id: user.id,
        ...parsed.data,
        is_external: true,
        is_verified: false,
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Failed to save custom resource." }, { status: 500 });
    }

    return NextResponse.json({ resource: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
