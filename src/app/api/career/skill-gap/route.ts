import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import { computeSkillGapLocally, SUPPORTED_ROLE_LABELS } from "@/lib/ai/local-nlp";
import { aiTelemetry } from "@/lib/ai/telemetry";
import {
  computeAnalysisInputHash,
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import { skillGapRequestSchema } from "@/features/phase2/validation";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import type { ResumeContent } from "@/types/phase2";

const safeArr = z.preprocess(
  (v) =>
    Array.isArray(v)
      ? v.filter((x) => typeof x === "string" && x.trim().length > 0).map((x) => x.trim())
      : [],
  z.array(z.string())
);

const planEnrichmentSchema = z.object({
  improvement_plan: safeArr,
  recommended_projects: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160),
        description: z.preprocess((v) => v ?? "", z.string().trim().max(350)),
        skills_practiced: safeArr,
      })
    )
    .max(4)
    .default([]),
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

    const parsed = skillGapRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Enter a target role." },
        { status: 400 }
      );
    }

    const ensured = await ensureStudentProfileRow(supabase, user);
    const profileSkills = ensured.profile?.skills ?? [];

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
      if (resume) {
        resumeId = resume.id;
        resumeContent = resume.content as ResumeContent;
        resumeText = resumeContentToPlainText(resumeContent);
      }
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

    // 1. CACHE CHECK (0 Gemini tokens!)
    const inputHash = computeAnalysisInputHash([
      "skill_gap_v3",
      parsed.data.target_role.toLowerCase(),
      parsed.data.job_description ?? "",
      profileSkills,
      resumeText,
    ]);
    const { data: cached, error: cacheErr } = await supabase
      .from("skill_gap_analyses")
      .select("*")
      .eq("user_id", user.id)
      .eq("input_hash", inputHash)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!cacheErr && cached) {
      aiTelemetry.recordRequest("STUDENT_AI");
      aiTelemetry.recordCacheHit("STUDENT_AI");
      return NextResponse.json({ analysis: cached, verified: true, cached: true });
    }

    // 2. DETERMINISTIC LOCAL SKILL GAP CALCULATION FIRST (0 tokens!)
    const { data: catalog } = await supabase
      .from("learning_resources")
      .select("title, skill_tags, external_url")
      .is("user_id", null)
      .limit(20);

    const localGap = computeSkillGapLocally(
      resumeContent,
      profileSkills,
      parsed.data.target_role,
      (catalog ?? []) as { title: string; skill_tags: string[]; external_url: string }[],
      parsed.data.job_description
    );

    if (localGap.needs_clarification) {
      aiTelemetry.recordRequest("STUDENT_AI");
      aiTelemetry.recordLocalHandled("STUDENT_AI");
      return NextResponse.json(
        {
          error: localGap.clarification_reason,
          needsClarification: true,
          supportedRoles: SUPPORTED_ROLE_LABELS,
        },
        { status: 422 }
      );
    }

    let improvement_plan = localGap.improvement_plan;
    let recommended_projects = localGap.recommended_projects;
    let modelUsed = "local-deterministic";
    let aiWarning: string | null = null;

    // 3. OPTIONAL COMPACT GEMINI PLAN ENRICHMENT (only when gaps exist!)
    if (localGap.skill_gaps.length > 0) {
      try {
        const { data: enriched, model } = await generateStructuredJson({
          scope: "general",
          maxOutputTokens: 500,
          temperature: 0.2,
          dedupKey: `gap:${inputHash}`,
          systemInstruction: `Write a crisp practical improvement_plan (3-4 steps) and 1-2 realistic project ideas for the missing skills only. Return JSON: {improvement_plan:[], recommended_projects:[{title,description,skills_practiced:[]}]}.`,
          prompt: `Role: ${parsed.data.target_role}\nExisting: ${localGap.current_skills.join(", ") || "none"}\nMissing: ${localGap.skill_gaps.join(", ")}`,
          schema: planEnrichmentSchema,
        });
        if (enriched.improvement_plan.length > 0) improvement_plan = enriched.improvement_plan;
        if (enriched.recommended_projects.length > 0) recommended_projects = enriched.recommended_projects;
        modelUsed = model;
      } catch (err) {
        aiTelemetry.recordLocalHandled("STUDENT_AI");
        aiWarning =
          err instanceof GeminiStructuredError
            ? err.userMessage
            : "Gemini unavailable; showing deterministic skill gap calculations.";
      }
    } else {
      aiTelemetry.recordRequest("STUDENT_AI");
      aiTelemetry.recordLocalHandled("STUDENT_AI");
    }

    let { data: saved, error: saveError } = await supabase
      .from("skill_gap_analyses")
      .insert({
        user_id: user.id,
        resume_id: resumeId,
        target_role: parsed.data.target_role,
        required_skills: localGap.required_skills,
        current_skills: localGap.current_skills,
        partially_matching_skills: localGap.partially_matching_skills,
        strengths: localGap.strengths,
        skill_gaps: localGap.skill_gaps,
        improvement_plan,
        recommended_resources: localGap.recommended_resources,
        recommended_projects,
        input_hash: inputHash,
        model_used: modelUsed,
      })
      .select("*")
      .single();

    if (saveError && (saveError.code === "PGRST204" || saveError.message.toLowerCase().includes("column"))) {
      const retry = await supabase
        .from("skill_gap_analyses")
        .insert({
          user_id: user.id,
          resume_id: resumeId,
          target_role: parsed.data.target_role,
          required_skills: localGap.required_skills,
          current_skills: localGap.current_skills,
          strengths: localGap.strengths,
          skill_gaps: localGap.skill_gaps,
          recommended_resources: localGap.recommended_resources,
          recommended_projects,
          model_used: modelUsed,
        })
        .select("*")
        .single();
      saved = retry.data
        ? { ...retry.data, partially_matching_skills: localGap.partially_matching_skills, improvement_plan }
        : null;
      saveError = retry.error;
    }

    if (saveError || !saved) {
      return NextResponse.json({ error: "Skill gap analysis could not be saved." }, { status: 500 });
    }

    return NextResponse.json({
      analysis: saved,
      requirementSource: localGap.requirement_source,
      matchedRole: localGap.matched_role,
      verified: true,
      cached: false,
      mode: modelUsed === "local-deterministic" ? "local" : "hybrid",
      aiWarning,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
