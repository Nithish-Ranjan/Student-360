import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { learningProgressUpdateSchema } from "@/features/phase2/validation";

const uuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid progress item ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }
    const parsed = learningProgressUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update." },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.status === "completed") {
      updateData.progress_percent = 100;
      updateData.completed_at = new Date().toISOString();
    } else if (parsed.data.status === "planned" || parsed.data.status === "in_progress") {
      updateData.completed_at = null;
      if (parsed.data.progress_percent === 100) {
        updateData.progress_percent = 50;
      }
    }

    const { data, error } = await supabase
      .from("learning_progress")
      .update(updateData)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: "Learning item not found." }, { status: error ? 500 : 404 });
    }
    return NextResponse.json({ item: data, verified: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid item ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();
    const { error, count } = await supabase
      .from("learning_progress")
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) return NextResponse.json({ error: "Failed to remove item." }, { status: 500 });
    if (!count) return NextResponse.json({ error: "Item not found." }, { status: 404 });
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
