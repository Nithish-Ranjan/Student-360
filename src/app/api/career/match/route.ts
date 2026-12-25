import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import { matchJobLocally } from "@/lib/ai/local-nlp";
import { aiTelemetry } from "@/lib/ai/telemetry";
import {
  computeAnalysisInputHash,
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import { jobMatchRequestSchema } from "@/features/phase2/validation";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import type { ResumeContent } from "@/types/phase2";

const safeArr = z.preprocess(
  (v) =>
    Array.isArray(v)
      ? v.filter((x) => typeof x === "string" && x.trim().length > 0).map((x) => x.trim())
      : [],
  z.array(z.string())
);

const enrichmentSchema = z.object({
  explanation: z.string().trim().min(5).max(800),
  qualification_match: z.preprocess((v) => v ?? "", z.string().trim().max(400)),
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
        { error: parsed.error.issues[0]?.message ?? "Please provide a job description (at least 20 characters)." },
        { status: 400 }
      );
    }

    let resumeId: string | null = null;
    let resumeContent: ResumeContent | null = null;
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
      resumeContent = resume.content as ResumeContent;
      resumeText = resumeContentToPlainText(resumeContent);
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
        resumeContent = primary.content as ResumeContent;
        resumeText = resumeContentToPlainText(resumeContent);
      }
    }

    const ensured = await ensureStudentProfileRow(supabase, user);
    const profileSkills = ensured.profile?.skills ?? [];

    if (resumeText.length < 20 && profileSkills.length === 0) {
      return NextResponse.json(
        { error: "Upload/create a resume or add profile skills before matching a job description." },
        { status: 400 }
      );
    }

    // 1. CACHE CHECK (0 Gemini tokens!)
    const inputHash = computeAnalysisInputHash([
      "job_match_v2",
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
      aiTelemetry.recordRequest("STUDENT_AI");
      aiTelemetry.recordCacheHit("STUDENT_AI");
      return NextResponse.json({ match: cached, verified: true, cached: true });
    }

    // 2. DETERMINISTIC LOCAL MATCH FIRST (exact score, matching & missing skills!)
    const localMatch = matchJobLocally(resumeContent, profileSkills, parsed.data.job_description);
    let explanation = localMatch.explanation;
    let qualification_match = localMatch.qualification_match;
    let recommendations = localMatch.recommendations;
    let modelUsed = "local-deterministic";
    let aiWarning: string | null = null;

    // 3. OPTIONAL COMPACT GEMINI EXPLANATION ONLY when recognizable requirements exist
    if (localMatch.has_recognizable_requirements) {
      try {
        const { data: enriched, model } = await generateStructuredJson({
          scope: "general",
          maxOutputTokens: 450,
          temperature: 0.1,
          dedupKey: `match:${inputHash}`,
          systemInstruction: `Provide concise recommendations explaining this weighted job match WITHOUT inventing skills or claiming degrees are verified. Keep the weighted breakdown accurate. Return JSON: {explanation, qualification_match, recommendations:[]}.`,
          prompt: `Role: ${parsed.data.job_title ?? "N/A"}\nBreakdown: ${localMatch.score_breakdown.formula_summary}\nMatched: ${localMatch.matching_skills.join(", ") || "none"}\nMissing: ${localMatch.missing_skills.join(", ") || "none"}\nExperience: ${localMatch.relevant_experience.join(", ") || "none"}\nQualification: ${localMatch.qualification_match}`,
          schema: enrichmentSchema,
        });
        explanation = `${localMatch.score_breakdown.formula_summary} ${enriched.explanation}`.trim();
        qualification_match = localMatch.qualification_match;
        if (enriched.recommendations.length > 0) recommendations = enriched.recommendations;
        modelUsed = model;
      } catch (err) {
        aiTelemetry.recordLocalHandled("STUDENT_AI");
        aiWarning =
          err instanceof GeminiStructuredError
            ? err.userMessage
            : "Gemini unavailable; showing deterministic keyword match results.";
      }
    } else {
      aiTelemetry.recordRequest("STUDENT_AI");
      aiTelemetry.recordLocalHandled("STUDENT_AI");
    }

    let { data: saved, error: saveError } = await supabase
      .from("job_matches")
      .insert({
        user_id: user.id,
        resume_id: resumeId,
        job_title: parsed.data.job_title ?? null,
        company_name: parsed.data.company_name ?? null,
        job_description: parsed.data.job_description,
        match_score: localMatch.match_score,
        explanation,
        qualification_match,
        matching_skills: localMatch.matching_skills,
        missing_skills: localMatch.missing_skills,
        relevant_experience: localMatch.relevant_experience,
        improvement_areas: localMatch.improvement_areas,
        recommendations,
        input_hash: inputHash,
        model_used: modelUsed,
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
          match_score: localMatch.match_score,
          explanation,
          matching_skills: localMatch.matching_skills,
          missing_skills: localMatch.missing_skills,
          relevant_experience: localMatch.relevant_experience,
          recommendations,
          model_used: modelUsed,
        })
        .select("*")
        .single();
      saved = retry.data
        ? { ...retry.data, qualification_match, improvement_areas: localMatch.improvement_areas }
        : null;
      saveError = retry.error;
    }

    if (saveError || !saved) {
      return NextResponse.json({ error: "Match could not be saved." }, { status: 500 });
    }

    return NextResponse.json({
      match: saved,
      scoreBreakdown: localMatch.score_breakdown,
      hasRecognizableRequirements: localMatch.has_recognizable_requirements,
      verified: true,
      cached: false,
      mode: modelUsed === "local-deterministic" ? "local" : "hybrid",
      aiWarning,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
