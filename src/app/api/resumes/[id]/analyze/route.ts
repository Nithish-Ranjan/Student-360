import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  computeAnalysisInputHash,
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import type { ResumeContent } from "@/types/phase2";

const uuidSchema = z.string().uuid();

const safeArr = z.preprocess(
  (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim().length > 0).map((x) => x.trim()) : []),
  z.array(z.string())
);

const resumeAnalysisSchema = z.object({
  overall_score: z.coerce.number().int().min(0).max(100),
  summary: z.string().trim().min(5).max(1200),
  clarity_notes: z.preprocess((v) => v ?? "", z.string().trim().max(800)),
  structure_notes: z.preprocess((v) => v ?? "", z.string().trim().max(800)),
  completeness_notes: z.preprocess((v) => v ?? "", z.string().trim().max(800)),
  relevance_notes: z.preprocess((v) => v ?? "", z.string().trim().max(800)),
  formatting_feedback: z.preprocess((v) => v ?? "", z.string().trim().max(800)),
  content_feedback: z.preprocess((v) => v ?? "", z.string().trim().max(800)),
  strengths: safeArr,
  weaknesses: safeArr,
  missing_info: safeArr,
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

    const plainText = resumeContentToPlainText(resume.content as ResumeContent);
    if (plainText.length < 25) {
      return NextResponse.json(
        {
          error:
            "Add more details (education, skills, projects, or summary) before running resume analysis.",
        },
        { status: 400 }
      );
    }

    // Token-saving cache: return existing analysis if resume content hasn't changed
    const inputHash = computeAnalysisInputHash(["resume_analysis", resume.id, plainText]);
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
        return NextResponse.json({ analysis: cached, verified: true, cached: true });
      }
    }

    const { data: analysis, model } = await generateStructuredJson({
      scope: "general",
      maxOutputTokens: 1100,
      temperature: 0.15,
      systemInstruction: `Evaluate ONLY the student's actual resume text below. Never invent qualifications or fake praise.
Return concise JSON: {overall_score:0-100, summary, clarity_notes, structure_notes, completeness_notes, relevance_notes, formatting_feedback, content_feedback, strengths:[], weaknesses:[], missing_info:[], recommendations:[]}.`,
      prompt: `Title: ${resume.title}\n\n${plainText.slice(0, 9000)}`,
      schema: resumeAnalysisSchema,
    });

    let { data: saved, error: saveError } = await supabase
      .from("resume_analyses")
      .insert({
        user_id: user.id,
        resume_id: resume.id,
        overall_score: analysis.overall_score,
        summary: analysis.summary,
        clarity_notes: analysis.clarity_notes,
        structure_notes: analysis.structure_notes,
        completeness_notes: analysis.completeness_notes,
        relevance_notes: analysis.relevance_notes,
        formatting_feedback: analysis.formatting_feedback,
        content_feedback: analysis.content_feedback,
        strengths: analysis.strengths,
        weaknesses: analysis.weaknesses,
        missing_info: analysis.missing_info,
        recommendations: analysis.recommendations,
        input_hash: inputHash,
        model_used: model,
      })
      .select("*")
      .single();

    // Graceful fallback if migration 0006 extra columns haven't been run yet
    if (saveError && (saveError.code === "PGRST204" || saveError.message.toLowerCase().includes("column"))) {
      const retry = await supabase
        .from("resume_analyses")
        .insert({
          user_id: user.id,
          resume_id: resume.id,
          overall_score: analysis.overall_score,
          summary: analysis.summary,
          clarity_notes: analysis.clarity_notes,
          structure_notes: analysis.structure_notes,
          completeness_notes: analysis.completeness_notes,
          relevance_notes: analysis.relevance_notes,
          strengths: analysis.strengths,
          missing_info: analysis.missing_info,
          recommendations: analysis.recommendations,
          model_used: model,
        })
        .select("*")
        .single();
      saved = retry.data
        ? {
            ...retry.data,
            weaknesses: analysis.weaknesses,
            formatting_feedback: analysis.formatting_feedback,
            content_feedback: analysis.content_feedback,
          }
        : null;
      saveError = retry.error;
    }

    if (saveError || !saved) {
      return NextResponse.json(
        { error: "Analysis completed but could not be saved to Supabase." },
        { status: 500 }
      );
    }

    return NextResponse.json({ analysis: saved, verified: true, cached: false });
  } catch (error) {
    if (error instanceof GeminiStructuredError) {
      return NextResponse.json({ error: error.userMessage }, { status: error.status });
    }
    return handleApiError(error);
  }
}
