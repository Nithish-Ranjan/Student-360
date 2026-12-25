import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  isMigrationMissingError,
  learningProgressCreateSchema,
} from "@/features/phase2/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("learning_progress")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json({ error: "Phase 2 migration required.", migrationRequired: true }, { status: 503 });
      }
      return NextResponse.json({ error: "Unable to load learning plan." }, { status: 500 });
    }
    return NextResponse.json({ items: data ?? [] });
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
    const parsed = learningProgressCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid learning plan item." },
        { status: 400 }
      );
    }

    // Deduplicate if adding a resource already in the student's plan
    if (parsed.data.resource_id) {
      const { data: existing } = await supabase
        .from("learning_progress")
        .select("*")
        .eq("user_id", user.id)
        .eq("resource_id", parsed.data.resource_id)
        .maybeSingle();

      if (existing) {
        return NextResponse.json({ item: existing, deduplicated: true, verified: true });
      }
    }

    const completedAt =
      parsed.data.status === "completed" ? new Date().toISOString() : null;
    const progressPercent =
      parsed.data.status === "completed" ? 100 : parsed.data.progress_percent;

    const { data, error } = await supabase
      .from("learning_progress")
      .insert({
        user_id: user.id,
        ...parsed.data,
        progress_percent: progressPercent,
        completed_at: completedAt,
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Failed to add to learning plan." }, { status: 500 });
    }
    return NextResponse.json({ item: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
