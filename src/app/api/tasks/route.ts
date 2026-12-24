import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { taskCreateSchema } from "@/features/profile/validation";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("tasks")
      .select("id, user_id, title, description, due_date, status, created_at, updated_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);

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

    const parsed = taskCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid task payload." },
        { status: 400 }
      );
    }

    if (parsed.data.client_request_id) {
      const { data: existing } = await supabase
        .from("tasks")
        .select("*")
        .eq("user_id", user.id)
        .eq("client_request_id", parsed.data.client_request_id)
        .maybeSingle();

      if (existing) {
        return NextResponse.json({ task: existing, deduplicated: true, verified: true });
      }
    }

    const { data, error } = await supabase
      .from("tasks")
      .insert({
        user_id: user.id,
        title: parsed.data.title,
        description: parsed.data.description ?? null,
        due_date: parsed.data.due_date ?? null,
        status: "pending",
        client_request_id: parsed.data.client_request_id ?? null,
      })
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505" && parsed.data.client_request_id) {
        const { data: existing } = await supabase
          .from("tasks")
          .select("*")
          .eq("user_id", user.id)
          .eq("client_request_id", parsed.data.client_request_id)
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

    if (verifyError || !verified || verified.title !== parsed.data.title) {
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
