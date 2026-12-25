import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { projectUpdateSchema } from "@/features/phase2/validation";
import type { ProjectAttachment } from "@/types/phase2";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("student_projects")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json({ project: data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = projectUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid project update." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("student_projects")
      .update(parsed.data)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.code === "23514" ? "End date cannot be earlier than start date." : "Unable to update project." },
        { status: error ? 400 : 404 }
      );
    }

    return NextResponse.json({ project: data, verified: true });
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
      return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();

    const { data: existing } = await supabase
      .from("student_projects")
      .select("attachments")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    // Best-effort cleanup of user's private storage attachments
    const attachments = Array.isArray(existing.attachments)
      ? (existing.attachments as ProjectAttachment[])
      : [];
    if (attachments.length > 0) {
      await supabase.storage
        .from("project-assets")
        .remove(attachments.map((a) => a.path));
    }

    const { error } = await supabase
      .from("student_projects")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: "Failed to delete project." }, { status: 500 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
