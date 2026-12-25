import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  isMigrationMissingError,
  scheduleCreateSchema,
} from "@/features/phase2/validation";

export async function GET(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    let query = supabase
      .from("schedule_entries")
      .select("*")
      .eq("user_id", user.id)
      .order("entry_date", { ascending: true })
      .order("start_time", { ascending: true });

    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) query = query.gte("entry_date", from);
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) query = query.lte("entry_date", to);

    const { data, error } = await query.limit(100);
    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json({ error: "Phase 2 migration required.", migrationRequired: true }, { status: 503 });
      }
      return NextResponse.json({ error: "Unable to load schedule." }, { status: 500 });
    }
    return NextResponse.json({ entries: data ?? [] });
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
    const parsed = scheduleCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid schedule entry." },
        { status: 400 }
      );
    }

    // Check overlapping slots on the same day to prevent accidental duplicates
    const { data: sameDay } = await supabase
      .from("schedule_entries")
      .select("id, title, start_time, end_time")
      .eq("user_id", user.id)
      .eq("entry_date", parsed.data.entry_date);

    const overlap = (sameDay ?? []).find((s) => {
      const startA = parsed.data.start_time.slice(0, 5);
      const endA = parsed.data.end_time.slice(0, 5);
      const startB = String(s.start_time).slice(0, 5);
      const endB = String(s.end_time).slice(0, 5);
      return startA < endB && endA > startB;
    });

    if (overlap) {
      return NextResponse.json(
        {
          error: `This overlaps with "${overlap.title}" (${String(overlap.start_time).slice(0, 5)}–${String(overlap.end_time).slice(0, 5)}) on ${parsed.data.entry_date}.`,
        },
        { status: 409 }
      );
    }

    const { data, error } = await supabase
      .from("schedule_entries")
      .insert({ user_id: user.id, ...parsed.data })
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "An identical schedule entry already exists." }, { status: 409 });
      }
      return NextResponse.json({ error: "Failed to save schedule entry." }, { status: 500 });
    }

    return NextResponse.json({ entry: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
