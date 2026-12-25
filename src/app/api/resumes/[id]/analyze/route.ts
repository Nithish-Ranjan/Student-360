import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import type { ResumeContent } from "@/types/phase2";

const uuidSchema = z.string().uuid();

const resumeAnalysisSchema = z.object({
  overall_score: z.number().int().min(0).max(100),
  summary: z.string().trim().min(10).max(1500),
  clarity_notes: z.string().trim().max(1000),
  structure_notes: z.string().trim().max(1000),
  completeness_notes: z.string().trim().max(1000),
  relevance_notes: z.string().trim().max(1000),
  strengths: z.array(z.string().trim().min(1).max(300)).max(12),
  missing_info: z.array(z.string().trim().min(1).max(300)).max(12),
  recommendations: z.array(z.string().trim().min(1).max(350)).max(15),
});

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Invalid resume ID." }, { status: 400 });
    }
    const { user, supabase } = await requireAuthenticatedUser();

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
            "Add more details (education, skills, projects, or summary) to your resume before requesting an AI analysis.",
        },
        { status: 400 }
      );
    }

    const { data: analysis, model } = await generateStructuredJson({
      systemInstruction: `You are an honest, constructive university career advisor evaluating a student's actual resume.
Strict rules:
- Evaluate ONLY the information provided in the resume below.
- NEVER invent, fabricate, or assume experience, qualifications, metrics, or achievements the student did not list.
- Evaluate clarity, structure, completeness, and relevance honestly.
- Provide actionable, specific recommendations the student can apply immediately.
- Keep tone encouraging, clear, and concise.

Return strictly JSON matching:
{
  "overall_score": 0-100 integer,
  "summary": "2-3 sentence honest overview",
  "clarity_notes": "assessment of wording and readability",
  "structure_notes": "assessment of section ordering and balance",
  "completeness_notes": "assessment of missing or sparse sections",
  "relevance_notes": "assessment of alignment to student/graduate hiring",
  "strengths": ["..."],
  "missing_info": ["..."],
  "recommendations": ["..."]
}`,
      prompt: `Resume Title: ${resume.title}\n\nActual Resume Content:\n${plainText}`,
      schema: resumeAnalysisSchema,
      temperature: 0.2,
    });

    const { data: saved, error: saveError } = await supabase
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

    if (saveError || !saved) {
      return NextResponse.json(
        { error: "Analysis completed but could not be saved to Supabase." },
        { status: 500 }
      );
    }

    return NextResponse.json({ analysis: saved, verified: true });
  } catch (error) {
    if (error instanceof GeminiStructuredError) {
      return NextResponse.json({ error: error.userMessage }, { status: error.status });
    }
    return handleApiError(error);
  }
}
