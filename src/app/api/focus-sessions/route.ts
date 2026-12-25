import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  focusSessionCreateSchema,
  isMigrationMissingError,
} from "@/features/phase2/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("focus_sessions")
      .select("*")
      .eq("user_id", user.id)
      .order("started_at", { ascending: false })
      .limit(50);

    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json({ error: "Phase 2 migration required.", migrationRequired: true }, { status: 503 });
      }
      return NextResponse.json({ error: "Unable to load focus sessions." }, { status: 500 });
    }
    return NextResponse.json({ sessions: data ?? [] });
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
    const parsed = focusSessionCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid focus session." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("focus_sessions")
      .insert({
        user_id: user.id,
        task_id: parsed.data.task_id ?? null,
        title: parsed.data.title,
        planned_minutes: parsed.data.planned_minutes,
        actual_seconds: parsed.data.actual_seconds,
        status: parsed.data.status,
        started_at: parsed.data.started_at,
        ended_at: parsed.data.ended_at ?? new Date().toISOString(),
        notes: parsed.data.notes ?? null,
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Failed to save focus session." }, { status: 500 });
    }
    return NextResponse.json({ session: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
