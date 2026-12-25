import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import {
  computeAnalysisInputHash,
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import { jobMatchRequestSchema } from "@/features/phase2/validation";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import type { ResumeContent } from "@/types/phase2";

const safeArr = z.preprocess(
  (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim().length > 0).map((x) => x.trim()) : []),
  z.array(z.string())
);

const jobMatchResultSchema = z.object({
  match_score: z.coerce.number().int().min(0).max(100),
  explanation: z.string().trim().min(5).max(1200),
  qualification_match: z.preprocess((v) => v ?? "", z.string().trim().max(700)),
  matching_skills: safeArr,
  missing_skills: safeArr,
  relevant_experience: safeArr,
  improvement_areas: safeArr,
  recommendations: safeArr,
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
        { error: parsed.error.issues[0]?.message ?? "Please provide a complete job description (at least 20 characters)." },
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

    const ensured = await ensureStudentProfileRow(supabase, user);
    const profileSkills = (ensured.profile?.skills ?? []).join(", ");

    if (resumeText.length < 20 && profileSkills.length === 0) {
      return NextResponse.json(
        { error: "Create or upload a resume (or add profile skills) before matching a job description." },
        { status: 400 }
      );
    }

    // Token-saving cache: return cached match if resume + JD are identical
    const inputHash = computeAnalysisInputHash([
      "job_match",
      resumeId,
      resumeText,
      parsed.data.job_description,
    ]);
    const { data: cached, error: cacheErr } = await supabase
      .from("job_matches")
      .select("*")
      .eq("user_id", user.id)
      .eq("input_hash", inputHash)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!cacheErr && cached) {
      return NextResponse.json({ match: cached, verified: true, cached: true });
    }

    const { data: match, model } = await generateStructuredJson({
      scope: "general",
      maxOutputTokens: 1100,
      temperature: 0.1,
      systemInstruction: `Compare ONLY the student's actual resume/profile against the supplied job description. Never invent skills or experience.
Return concise JSON: {match_score:0-100, explanation, qualification_match, matching_skills:[], missing_skills:[], relevant_experience:[], improvement_areas:[], recommendations:[]}.`,
      prompt: `Role: ${parsed.data.job_title ?? "Not given"} | Company: ${parsed.data.company_name ?? "Not given"}\n\nJD:\n${parsed.data.job_description.slice(0, 7000)}\n\nResume:\n${resumeText.slice(0, 6000) || "(none)"}\nProfile Skills: ${profileSkills || "(none)"}`,
      schema: jobMatchResultSchema,
    });

    let { data: saved, error: saveError } = await supabase
      .from("job_matches")
      .insert({
        user_id: user.id,
        resume_id: resumeId,
        job_title: parsed.data.job_title ?? null,
        company_name: parsed.data.company_name ?? null,
        job_description: parsed.data.job_description,
        match_score: match.match_score,
        explanation: match.explanation,
        qualification_match: match.qualification_match,
        matching_skills: match.matching_skills,
        missing_skills: match.missing_skills,
        relevant_experience: match.relevant_experience,
        improvement_areas: match.improvement_areas,
        recommendations: match.recommendations,
        input_hash: inputHash,
        model_used: model,
      })
      .select("*")
      .single();

    if (saveError && (saveError.code === "PGRST204" || saveError.message.toLowerCase().includes("column"))) {
      const retry = await supabase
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
      saved = retry.data
        ? {
            ...retry.data,
            qualification_match: match.qualification_match,
            improvement_areas: match.improvement_areas,
          }
        : null;
      saveError = retry.error;
    }

    if (saveError || !saved) {
      return NextResponse.json(
        { error: "Match completed but could not be saved." },
        { status: 500 }
      );
    }

    return NextResponse.json({ match: saved, verified: true, cached: false });
  } catch (error) {
    if (error instanceof GeminiStructuredError) {
      return NextResponse.json({ error: error.userMessage }, { status: error.status });
    }
    return handleApiError(error);
  }
}
