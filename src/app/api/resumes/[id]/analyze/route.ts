import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { auditResumeLocally } from "@/lib/ai/local-nlp";
import { aiTelemetry } from "@/lib/ai/telemetry";
import {
  computeAnalysisInputHash,
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import type { ResumeContent } from "@/types/phase2";

const uuidSchema = z.string().uuid();

const safeArr = z.preprocess(
  (v) =>
    Array.isArray(v)
      ? v.filter((x) => typeof x === "string" && x.trim().length > 0).map((x) => x.trim())
      : [],
  z.array(z.string())
);

const qualitativeSchema = z.object({
  summary: z.string().trim().min(5).max(900),
  formatting_feedback: z.preprocess((v) => v ?? "", z.string().trim().max(500)),
  content_feedback: z.preprocess((v) => v ?? "", z.string().trim().max(500)),
  weaknesses: safeArr,
  recommendations: safeArr,
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid resume ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get("refresh") === "1";

    const { data: resume, error: fetchError } = await supabase
      .from("resumes")
      .select("id, title, content")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchError || !resume) {
      return NextResponse.json({ error: "Resume not found." }, { status: 404 });
    }

    const content = resume.content as ResumeContent;
    const plainText = resumeContentToPlainText(content);
    if (plainText.length < 25) {
      return NextResponse.json(
        { error: "Add more resume details before running analysis." },
        { status: 400 }
      );
    }

    // 1. CACHE HIT CHECK (0 Gemini tokens!)
    const inputHash = computeAnalysisInputHash(["resume_analysis_v2", resume.id, plainText]);
    if (!forceRefresh) {
      const { data: cached, error: cacheErr } = await supabase
        .from("resume_analyses")
        .select("*")
        .eq("user_id", user.id)
        .eq("resume_id", resume.id)
        .eq("input_hash", inputHash)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cacheErr && cached) {
        aiTelemetry.recordRequest("STUDENT_AI");
        aiTelemetry.recordCacheHit("STUDENT_AI");
        return NextResponse.json({ analysis: cached, verified: true, cached: true });
      }
    }

    // 2. DETERMINISTIC LOCAL AUDIT FIRST (always runs, 0 tokens!)
    const localAudit = auditResumeLocally(content);
    let summary = localAudit.summary;
    let formatting_feedback = localAudit.formatting_feedback;
    let content_feedback = localAudit.content_feedback;
    let weaknesses = localAudit.weaknesses;
    let recommendations = localAudit.recommendations;
    let modelUsed = "local-deterministic";
    let aiUnavailableNote: string | null = null;

    // 3. OPTIONAL COMPACT GEMINI QUALITATIVE ENRICHMENT (background priority)
    try {
      const { data: aiNotes, model } = await generateStructuredJson({
        scope: "general",
        maxOutputTokens: 600,
        temperature: 0.15,
        dedupKey: `analyze:${inputHash}`,
        systemInstruction: `Provide concise qualitative feedback ONLY on the provided resume snapshot and local audit score (${localAudit.overall_score}/100). Never invent qualifications.
JSON: {summary, formatting_feedback, content_feedback, weaknesses:[], recommendations:[]}.`,
        prompt: `Missing: ${localAudit.missing_info.join(", ") || "none"}\n\n${plainText.slice(0, 5500)}`,
        schema: qualitativeSchema,
      });
      summary = aiNotes.summary;
      formatting_feedback = aiNotes.formatting_feedback || formatting_feedback;
      content_feedback = aiNotes.content_feedback || content_feedback;
      if (aiNotes.weaknesses.length > 0) weaknesses = Array.from(new Set([...weaknesses, ...aiNotes.weaknesses]));
      if (aiNotes.recommendations.length > 0) recommendations = aiNotes.recommendations;
      modelUsed = model;
    } catch (err) {
      aiTelemetry.recordLocalHandled("STUDENT_AI");
      aiUnavailableNote =
        err instanceof GeminiStructuredError
          ? err.userMessage
          : "Gemini is temporarily unavailable; showing deterministic local audit results.";
    }

    let { data: saved, error: saveError } = await supabase
      .from("resume_analyses")
      .insert({
        user_id: user.id,
        resume_id: resume.id,
        overall_score: localAudit.overall_score,
        summary,
        clarity_notes: localAudit.clarity_notes,
        structure_notes: localAudit.structure_notes,
        completeness_notes: localAudit.completeness_notes,
        relevance_notes: localAudit.relevance_notes,
        formatting_feedback,
        content_feedback,
        strengths: localAudit.strengths,
        weaknesses,
        missing_info: localAudit.missing_info,
        recommendations,
        input_hash: inputHash,
        model_used: modelUsed,
      })
      .select("*")
      .single();

    if (saveError && (saveError.code === "PGRST204" || saveError.message.toLowerCase().includes("column"))) {
      const retry = await supabase
        .from("resume_analyses")
        .insert({
          user_id: user.id,
          resume_id: resume.id,
          overall_score: localAudit.overall_score,
          summary,
          clarity_notes: localAudit.clarity_notes,
          structure_notes: localAudit.structure_notes,
          completeness_notes: localAudit.completeness_notes,
          relevance_notes: localAudit.relevance_notes,
          strengths: localAudit.strengths,
          missing_info: localAudit.missing_info,
          recommendations,
          model_used: modelUsed,
        })
        .select("*")
        .single();
      saved = retry.data
        ? { ...retry.data, weaknesses, formatting_feedback, content_feedback }
        : null;
      saveError = retry.error;
    }

    if (saveError || !saved) {
      return NextResponse.json(
        { error: "Analysis could not be saved to Supabase." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      analysis: saved,
      verified: true,
      cached: false,
      mode: modelUsed === "local-deterministic" ? "local" : "hybrid",
      aiWarning: aiUnavailableNote,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
