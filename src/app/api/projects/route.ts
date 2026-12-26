import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  isMigrationMissingError,
  projectCreateSchema,
} from "@/features/phase2/validation";
import type { ProjectAttachment } from "@/types/phase2";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("student_projects")
      .select("*")
      .eq("user_id", user.id)
      .order("is_featured", { ascending: false })
      .order("updated_at", { ascending: false });

    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json(
          { error: "Run 0003_phase2_growth_ecosystem.sql in Supabase Cloud.", migrationRequired: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Unable to load projects." }, { status: 500 });
    }

    // Generate short-lived signed URLs for private project attachments
    const projects = await Promise.all(
      (data ?? []).map(async (proj) => {
        const attachments = Array.isArray(proj.attachments)
          ? (proj.attachments as ProjectAttachment[])
          : [];
        if (attachments.length === 0) return proj;
        const hydrated = await Promise.all(
          attachments.map(async (att) => {
            const { data: signed } = await supabase.storage
              .from("project-assets")
              .createSignedUrl(att.path, 3600);
            return { ...att, signed_url: signed?.signedUrl ?? null };
          })
        );
        return { ...proj, attachments: hydrated };
      })
    );

    return NextResponse.json({ projects });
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

    const parsed = projectCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid project data." },
        { status: 400 }
      );
    }

    // ALWAYS save newly created projects as DRAFT & hidden from public portfolio by default.
    // Publication requires explicit review & confirmation via /api/projects/[id]/publish.
    const { data, error } = await supabase
      .from("student_projects")
      .insert({
        user_id: user.id,
        ...parsed.data,
        show_in_portfolio: false,
        publication_status: "draft",
        attachments: [],
      })
      .select("*")
      .single();

    if (error || !data) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json(
          { error: "Run 0003_phase2_growth_ecosystem.sql in Supabase Cloud.", migrationRequired: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Failed to create project." }, { status: 500 });
    }

    return NextResponse.json({ project: data, verified: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
