import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import type { ProjectAttachment } from "@/types/phase2";

const uuidSchema = z.string().uuid();
const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/plain",
  "text/markdown",
]);

function sanitizeFilename(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80);
}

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

    const { data: project } = await supabase
      .from("student_projects")
      .select("id, attachments")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided." }, { status: 400 });
    }
    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: "File exceeds 5 MB limit." }, { status: 400 });
    }
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: "Only JPG, PNG, WebP, PDF, TXT, and Markdown files are allowed." },
        { status: 400 }
      );
    }

    const cleanName = sanitizeFilename(file.name || "attachment");
    const objectPath = `${user.id}/${id}/${Date.now()}-${cleanName}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from("project-assets")
      .upload(objectPath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        {
          error:
            uploadError.message.toLowerCase().includes("bucket")
              ? "Storage bucket 'project-assets' is missing. Run 0004_phase2_storage_projects.sql in Supabase Cloud."
              : "Failed to upload file to private Supabase Storage.",
        },
        { status: 500 }
      );
    }

    const currentAttachments = Array.isArray(project.attachments)
      ? (project.attachments as ProjectAttachment[])
      : [];
    const newEntry: ProjectAttachment = {
      path: objectPath,
      name: file.name,
      mime_type: file.type,
      size: file.size,
      uploaded_at: new Date().toISOString(),
    };
    const updatedList = [...currentAttachments, newEntry];

    const { error: dbError } = await supabase
      .from("student_projects")
      .update({ attachments: updatedList })
      .eq("id", id)
      .eq("user_id", user.id);

    if (dbError) {
      await supabase.storage.from("project-assets").remove([objectPath]);
      return NextResponse.json({ error: "Failed to save attachment metadata." }, { status: 500 });
    }

    const { data: signed } = await supabase.storage
      .from("project-assets")
      .createSignedUrl(objectPath, 3600);

    return NextResponse.json(
      { attachment: { ...newEntry, signed_url: signed?.signedUrl ?? null }, verified: true },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid project ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const objectPath = searchParams.get("path");
    if (!objectPath || !objectPath.startsWith(`${user.id}/${id}/`)) {
      return NextResponse.json({ error: "Invalid attachment path." }, { status: 400 });
    }

    const { data: project } = await supabase
      .from("student_projects")
      .select("attachments")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    await supabase.storage.from("project-assets").remove([objectPath]);

    const remaining = (
      Array.isArray(project.attachments) ? (project.attachments as ProjectAttachment[]) : []
    ).filter((a) => a.path !== objectPath);

    await supabase
      .from("student_projects")
      .update({ attachments: remaining })
      .eq("id", id)
      .eq("user_id", user.id);

    return NextResponse.json({ deleted: true, path: objectPath });
  } catch (error) {
    return handleApiError(error);
  }
}
