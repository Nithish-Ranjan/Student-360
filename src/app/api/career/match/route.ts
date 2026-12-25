import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import {
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import { jobMatchRequestSchema } from "@/features/phase2/validation";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import type { ResumeContent } from "@/types/phase2";

const jobMatchResultSchema = z.object({
  match_score: z.number().int().min(0).max(100),
  explanation: z.string().trim().min(10).max(1500),
  matching_skills: z.array(z.string().trim().min(1).max(100)).max(30),
  missing_skills: z.array(z.string().trim().min(1).max(100)).max(30),
  relevant_experience: z.array(z.string().trim().min(1).max(300)).max(15),
  recommendations: z.array(z.string().trim().min(1).max(350)).max(15),
});

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = jobMatchRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid job match request." },
        { status: 400 }
      );
    }

    let resumeId: string | null = null;
    let resumeText = "";

    if (parsed.data.resume_id) {
      const { data: resume } = await supabase
        .from("resumes")
        .select("id, content")
        .eq("id", parsed.data.resume_id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (!resume) {
        return NextResponse.json({ error: "Selected resume not found." }, { status: 404 });
      }
      resumeId = resume.id;
      resumeText = resumeContentToPlainText(resume.content as ResumeContent);
    } else {
      const { data: primary } = await supabase
        .from("resumes")
        .select("id, content")
        .eq("user_id", user.id)
        .order("is_primary", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (primary) {
        resumeId = primary.id;
        resumeText = resumeContentToPlainText(primary.content as ResumeContent);
      }
    }

    // Fallback/supplement with verified profile skills if resume is brief
    const ensured = await ensureStudentProfileRow(supabase, user);
    const profileContext = ensured.profile
      ? `Profile: ${ensured.profile.full_name}, ${ensured.profile.course_name ?? ""} at ${ensured.profile.college_name ?? ""}, Skills: ${(ensured.profile.skills ?? []).join(", ")}, Goals: ${ensured.profile.career_goals ?? ""}`
      : "";

    if (resumeText.length < 20 && (!ensured.profile || (ensured.profile.skills ?? []).length === 0)) {
      return NextResponse.json(
        { error: "Create a resume or add skills to your profile before matching a job description." },
        { status: 400 }
      );
    }

    const { data: match, model } = await generateStructuredJson({
      systemInstruction: `You are an objective career matching assistant. Compare a student's ACTUAL saved resume and verified profile against the provided job description.
Strict rules:
- NEVER invent skills, degrees, certifications, or experience not present in the student's actual resume/profile.
- Provide an explainable match_score (0-100) clearly justified in explanation.
- Clearly separate matching_skills (present in resume/profile AND relevant to JD) vs missing_skills (requested in JD but NOT evidenced in resume/profile).
- Keep recommendations practical and honest.

Return strictly JSON:
{
  "match_score": 0-100 integer,
  "explanation": "clear explanation of how the score was determined",
  "matching_skills": ["..."],
  "missing_skills": ["..."],
  "relevant_experience": ["..."],
  "recommendations": ["..."]
}`,
      prompt: `Job Title: ${parsed.data.job_title ?? "Not specified"}\nCompany: ${parsed.data.company_name ?? "Not specified"}\n\nJob Description:\n${parsed.data.job_description}\n\nStudent Resume:\n${resumeText || "(No saved resume yet)"}\n\n${profileContext}`,
      schema: jobMatchResultSchema,
      temperature: 0.15,
    });

    const { data: saved, error: saveError } = await supabase
      .from("job_matches")
      .insert({
        user_id: user.id,
        resume_id: resumeId,
        job_title: parsed.data.job_title ?? null,
        company_name: parsed.data.company_name ?? null,
        job_description: parsed.data.job_description,
        match_score: match.match_score,
        explanation: match.explanation,
        matching_skills: match.matching_skills,
        missing_skills: match.missing_skills,
        relevant_experience: match.relevant_experience,
        recommendations: match.recommendations,
        model_used: model,
      })
      .select("*")
      .single();

    if (saveError || !saved) {
      return NextResponse.json(
        { error: "Match analysis completed but could not be saved." },
        { status: 500 }
      );
    }

    return NextResponse.json({ match: saved, verified: true });
  } catch (error) {
    if (error instanceof GeminiStructuredError) {
      return NextResponse.json({ error: error.userMessage }, { status: error.status });
    }
    return handleApiError(error);
  }
}
