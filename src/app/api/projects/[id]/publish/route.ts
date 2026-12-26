import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { reviewProjectReadiness } from "@/lib/projects/review";

const uuidSchema = z.string().uuid();
const publishSchema = z.object({
  action: z.enum(["publish", "unpublish", "keep_draft"]),
  confirmed: z.boolean().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
    }

    const { user, supabase } = await requireAuthenticatedUser();
    const raw = await request.json().catch(() => null);
    const parsed = publishSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid publication request." }, { status: 400 });
    }

    const { data: project, error: readErr } = await supabase
      .from("student_projects")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (readErr || !project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    if (parsed.data.action === "publish") {
      if (!parsed.data.confirmed) {
        return NextResponse.json(
          { error: "Explicit student confirmation is required before publishing a project." },
          { status: 400 }
        );
      }
      const review = reviewProjectReadiness(project);
      if (review.invalidLinks.length > 0) {
        return NextResponse.json(
          { error: `Fix invalid links before publishing: ${review.invalidLinks.join("; ")}` },
          { status: 400 }
        );
      }
      const { data: updated, error: updErr } = await supabase
        .from("student_projects")
        .update({
          publication_status: "published",
          show_in_portfolio: true,
          published_at: new Date().toISOString(),
          last_reviewed_at: review.reviewedAt,
          review_summary: review,
        })
        .eq("id", id)
        .eq("user_id", user.id)
        .select("*")
        .single();

      if (updErr || !updated) {
        return NextResponse.json(
          { error: "Could not publish project. Apply migration 0010_project_publication_workflow.sql." },
          { status: updErr?.code === "PGRST204" || updErr?.code === "42703" ? 503 : 500 }
        );
      }
      return NextResponse.json({ project: updated, published: true });
    }

    if (parsed.data.action === "unpublish") {
      const { data: updated, error: updErr } = await supabase
        .from("student_projects")
        .update({
          publication_status: "unpublished",
          show_in_portfolio: false,
          published_at: null,
        })
        .eq("id", id)
        .eq("user_id", user.id)
        .select("*")
        .single();

      if (updErr || !updated) {
        return NextResponse.json({ error: "Could not unpublish project." }, { status: 500 });
      }
      return NextResponse.json({ project: updated, published: false });
    }

    const { data: updated, error: updErr } = await supabase
      .from("student_projects")
      .update({
        publication_status: "draft",
        show_in_portfolio: false,
      })
      .eq("id", id)
      .eq("user_id", user.id)
      .select("*")
      .single();

    if (updErr || !updated) {
      return NextResponse.json({ error: "Could not keep project as draft." }, { status: 500 });
    }
    return NextResponse.json({ project: updated, published: false });
  } catch (error) {
    return handleApiError(error);
  }
}
