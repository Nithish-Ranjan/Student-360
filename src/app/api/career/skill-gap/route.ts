import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import {
  computeAnalysisInputHash,
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import { skillGapRequestSchema } from "@/features/phase2/validation";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import type { ResumeContent } from "@/types/phase2";

const safeArr = z.preprocess(
  (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim().length > 0).map((x) => x.trim()) : []),
  z.array(z.string())
);

const skillGapSchema = z.object({
  required_skills: safeArr,
  current_skills: safeArr,
  partially_matching_skills: safeArr,
  strengths: safeArr,
  skill_gaps: safeArr,
  improvement_plan: safeArr,
  recommended_resources: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(180),
        reason: z.preprocess((v) => v ?? "", z.string().trim().max(300)),
        url: z.string().trim().max(400).nullish(),
      })
    )
    .max(10)
    .default([]),
  recommended_projects: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160),
        description: z.preprocess((v) => v ?? "", z.string().trim().max(400)),
        skills_practiced: safeArr,
      })
    )
    .max(6)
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
        resumeText = resumeContentToPlainText(resume.content as ResumeContent);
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
        resumeText = resumeContentToPlainText(primary.content as ResumeContent);
      }
    }

    // Token-saving cache: skip Gemini if target role + skills + resume are unchanged
    const inputHash = computeAnalysisInputHash([
      "skill_gap",
      parsed.data.target_role.toLowerCase(),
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
      return NextResponse.json({ analysis: cached, verified: true, cached: true });
    }

    const { data: catalog } = await supabase
      .from("learning_resources")
      .select("title, skill_tags, external_url")
      .is("user_id", null)
      .limit(16);

    const catalogCompact = (catalog ?? [])
      .map((r) => `- ${r.title} | ${(r.skill_tags ?? []).join(",")} | ${r.external_url}`)
      .join("\n");

    const { data: result, model } = await generateStructuredJson({
      scope: "general",
      maxOutputTokens: 1200,
      temperature: 0.15,
      systemInstruction: `Compare skills required for the target role against ONLY the student's actual profile skills and resume. Never invent skills.
Separate existing (current_skills), partially matching (partially_matching_skills), and missing (skill_gaps).
Provide a practical step-by-step improvement_plan. Prefer exact URLs from the Catalog below (null otherwise; never invent URLs).
Return concise JSON: {required_skills:[], current_skills:[], partially_matching_skills:[], strengths:[], skill_gaps:[], improvement_plan:[], recommended_resources:[{title,reason,url}], recommended_projects:[{title,description,skills_practiced:[]}]}.`,
      prompt: `Role: ${parsed.data.target_role}\nProfile Skills: ${profileSkills.join(", ") || "(none)"}\nResume:\n${resumeText.slice(0, 5000) || "(none)"}\n\nCatalog:\n${catalogCompact}`,
      schema: skillGapSchema,
    });

    let { data: saved, error: saveError } = await supabase
      .from("skill_gap_analyses")
      .insert({
        user_id: user.id,
        resume_id: resumeId,
        target_role: parsed.data.target_role,
        required_skills: result.required_skills,
        current_skills: result.current_skills,
        partially_matching_skills: result.partially_matching_skills,
        strengths: result.strengths,
        skill_gaps: result.skill_gaps,
        improvement_plan: result.improvement_plan,
        recommended_resources: result.recommended_resources,
        recommended_projects: result.recommended_projects,
        input_hash: inputHash,
        model_used: model,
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
          required_skills: result.required_skills,
          current_skills: result.current_skills,
          strengths: result.strengths,
          skill_gaps: result.skill_gaps,
          recommended_resources: result.recommended_resources,
          recommended_projects: result.recommended_projects,
          model_used: model,
        })
        .select("*")
        .single();
      saved = retry.data
        ? {
            ...retry.data,
            partially_matching_skills: result.partially_matching_skills,
            improvement_plan: result.improvement_plan,
          }
        : null;
      saveError = retry.error;
    }

    if (saveError || !saved) {
      return NextResponse.json(
        { error: "Skill gap analysis completed but could not be saved." },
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
