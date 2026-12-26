import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { reviewProjectReadiness } from "@/lib/projects/review";
import {
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";

const uuidSchema = z.string().uuid();

/**
 * Checks supplied http/https URLs with a short HEAD timeout (never blocks longer than 3s).
 */
async function probeUrlAccessible(url: string): Promise<"reachable" | "unreachable" | "skipped"> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "skipped";
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3000);
    try {
      const res = await fetch(url, { method: "HEAD", signal: ctrl.signal, redirect: "follow" });
      return res.status < 400 ? "reachable" : "unreachable";
    } finally {
      clearTimeout(t);
    }
  } catch {
    return "unreachable";
  }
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
    const body = (await request.json().catch(() => ({}))) as { aiConsent?: boolean };
    const aiConsent = body.aiConsent === true;

    const { data: project, error: readErr } = await supabase
      .from("student_projects")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (readErr || !project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const review = reviewProjectReadiness(project);

    // Non-blocking link reachability check
    const linkChecks: { label: string; url: string; status: string }[] = [];
    if (project.repo_url) {
      linkChecks.push({ label: "Repository URL", url: project.repo_url, status: await probeUrlAccessible(project.repo_url) });
    }
    if (project.live_url) {
      linkChecks.push({ label: "Live URL", url: project.live_url, status: await probeUrlAccessible(project.live_url) });
    }

    // Optional AI-assisted phrasing critique ONLY when student explicitly consented
    let aiSuggestions: string[] = [];
    let aiNote: string | null = null;
    if (aiConsent && (project.description || project.short_summary)) {
      try {
        const schema = z.object({
          suggestions: z.array(z.string().trim().min(5).max(200)).max(3),
        });
        const { data: aiOut } = await generateStructuredJson({
          scope: "general",
          maxOutputTokens: 250,
          temperature: 0.15,
          systemInstruction:
            "Give up to 3 concise phrasing suggestions to clarify this student project description. NEVER invent completed features, metrics, or technologies.",
          prompt: `Title: ${project.title}\nSummary: ${project.short_summary ?? ""}\nDescription: ${(project.description ?? "").slice(0, 1200)}\nContribution: ${project.contribution ?? ""}`,
          schema,
        });
        aiSuggestions = aiOut.suggestions;
        aiNote = "AI-generated suggestions (distinct from your actual project record).";
      } catch (err) {
        aiNote =
          err instanceof GeminiStructuredError
            ? `Optional AI critique unavailable (${err.userMessage}). Deterministic review completed.`
            : "Optional AI critique unavailable. Deterministic review completed.";
      }
    }

    // Save review metadata — NEVER auto-publish!
    const nextPubStatus =
      project.publication_status === "published" ? "published" : review.status;

    const fullSummary = {
      ...review,
      linkChecks,
      aiSuggestions,
      aiNote,
    };

    const { error: updErr } = await supabase
      .from("student_projects")
      .update({
        publication_status: nextPubStatus,
        last_reviewed_at: review.reviewedAt,
        review_summary: fullSummary,
      })
      .eq("id", id)
      .eq("user_id", user.id);

    if (updErr && updErr.code !== "PGRST204" && updErr.code !== "42703") {
      return NextResponse.json({ error: "Could not save project review." }, { status: 500 });
    }

    return NextResponse.json({
      review: fullSummary,
      publicationStatus: nextPubStatus,
      message: "Your project has been reviewed.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
