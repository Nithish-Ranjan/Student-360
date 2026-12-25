import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { resumeUpdateSchema } from "@/features/phase2/validation";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid resume ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("resumes")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: "Resume not found." }, { status: 404 });
    }
    return NextResponse.json({ resume: data });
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
      return NextResponse.json({ error: "Invalid resume ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = resumeUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid resume update." },
        { status: 400 }
      );
    }

    if (parsed.data.is_primary === true) {
      await supabase
        .from("resumes")
        .update({ is_primary: false })
        .eq("user_id", user.id)
        .neq("id", id);
    }

    const { data, error } = await supabase
      .from("resumes")
      .update(parsed.data)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        { error: "Unable to save resume changes.", verified: false },
        { status: error ? 500 : 404 }
      );
    }

    return NextResponse.json({ resume: data, verified: true });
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
      return NextResponse.json({ error: "Invalid resume ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();

    const { error, count } = await supabase
      .from("resumes")
      .delete({ count: "exact" })
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: "Failed to delete resume." }, { status: 500 });
    }
    if (!count) {
      return NextResponse.json({ error: "Resume not found." }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
