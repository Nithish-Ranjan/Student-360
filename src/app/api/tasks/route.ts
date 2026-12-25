import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { taskCreateSchema } from "@/features/profile/validation";
import { taskExtendedCreateSchema } from "@/features/phase2/validation";

export async function GET(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const priority = searchParams.get("priority");
    const category = searchParams.get("category");
    const sort = searchParams.get("sort") ?? "created_at";

    let query = supabase
      .from("tasks")
      .select("*")
      .eq("user_id", user.id);

    if (status && ["pending", "in_progress", "completed"].includes(status)) {
      query = query.eq("status", status);
    }
    if (priority && ["low", "medium", "high"].includes(priority)) {
      query = query.eq("priority", priority);
    }
    if (category && category !== "all") {
      query = query.eq("category", category);
    }

    if (sort === "due_date") {
      query = query.order("due_date", { ascending: true, nullsFirst: false });
    } else {
      query = query.order("created_at", { ascending: false });
    }

    const { data, error } = await query.limit(100);

    if (error) {
      return NextResponse.json(
        { error: "Unable to load tasks." },
        { status: 500 }
      );
    }

    return NextResponse.json({ tasks: data ?? [] });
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
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    // Validate with extended Phase 2 schema (backwards-compatible with Phase 1 payloads)
    const extParsed = taskExtendedCreateSchema.safeParse(rawBody);
    const baseParsed = taskCreateSchema.safeParse(rawBody);
    if (!extParsed.success && !baseParsed.success) {
      return NextResponse.json(
        { error: extParsed.error.issues[0]?.message ?? "Invalid task payload." },
        { status: 400 }
      );
    }

    const payload = extParsed.success
      ? extParsed.data
      : {
          title: baseParsed.data!.title,
          description: baseParsed.data!.description ?? null,
          due_date: baseParsed.data!.due_date ?? null,
          priority: "medium" as const,
          category: "general",
          is_deadline: false,
          status: "pending" as const,
          client_request_id: baseParsed.data!.client_request_id,
        };

    if (payload.client_request_id) {
      const { data: existing } = await supabase
        .from("tasks")
        .select("*")
        .eq("user_id", user.id)
        .eq("client_request_id", payload.client_request_id)
        .maybeSingle();

      if (existing) {
        return NextResponse.json({ task: existing, deduplicated: true, verified: true });
      }
    }

    const insertRow = {
      user_id: user.id,
      title: payload.title,
      description: payload.description ?? null,
      due_date: payload.due_date ?? null,
      status: payload.status ?? "pending",
      priority: payload.priority ?? "medium",
      category: payload.category ?? "general",
      is_deadline: payload.is_deadline ?? false,
      completed_at: payload.status === "completed" ? new Date().toISOString() : null,
      client_request_id: payload.client_request_id ?? null,
    };

    let { data, error } = await supabase
      .from("tasks")
      .insert(insertRow)
      .select("*")
      .single();

    // Graceful backwards compatibility if Phase 2 ALTER TABLE columns aren't applied yet
    if (error && (error.code === "PGRST204" || error.message.toLowerCase().includes("column"))) {
      const retry = await supabase
        .from("tasks")
        .insert({
          user_id: user.id,
          title: payload.title,
          description: payload.description ?? null,
          due_date: payload.due_date ?? null,
          status: payload.status ?? "pending",
          client_request_id: payload.client_request_id ?? null,
        })
        .select("*")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (error.code === "23505" && payload.client_request_id) {
        const { data: existing } = await supabase
          .from("tasks")
          .select("*")
          .eq("user_id", user.id)
          .eq("client_request_id", payload.client_request_id)
          .maybeSingle();
        if (existing) {
          return NextResponse.json({ task: existing, deduplicated: true, verified: true });
        }
      }
      console.error("[Tasks POST] insert failed:", error.code, error.message);
      return NextResponse.json(
        { error: "Failed to create task in Supabase.", verified: false },
        { status: 500 }
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Failed to create task.", verified: false },
        { status: 500 }
      );
    }

    // Re-read to verify persisted row
    const { data: verified, error: verifyError } = await supabase
      .from("tasks")
      .select("*")
      .eq("id", data.id)
      .eq("user_id", user.id)
      .single();

    if (verifyError || !verified || verified.title !== payload.title) {
      return NextResponse.json(
        { error: "Task creation could not be verified in Supabase.", verified: false },
        { status: 500 }
      );
    }

    return NextResponse.json({ task: verified, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
