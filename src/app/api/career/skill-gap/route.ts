import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import {
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";
import { skillGapRequestSchema } from "@/features/phase2/validation";
import { resumeContentToPlainText } from "@/features/career/resume-helpers";
import type { ResumeContent } from "@/types/phase2";

const skillGapSchema = z.object({
  required_skills: z.array(z.string().trim().min(1).max(100)).max(25),
  current_skills: z.array(z.string().trim().min(1).max(100)).max(25),
  strengths: z.array(z.string().trim().min(1).max(200)).max(15),
  skill_gaps: z.array(z.string().trim().min(1).max(150)).max(20),
  recommended_resources: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(180),
        reason: z.string().trim().min(1).max(300),
        url: z.string().trim().max(400).nullish(),
      })
    )
    .max(10),
  recommended_projects: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160),
        description: z.string().trim().min(1).max(400),
        skills_practiced: z.array(z.string().trim().min(1).max(80)).max(8),
      })
    )
    .max(6),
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
        { error: parsed.error.issues[0]?.message ?? "Invalid skill gap request." },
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

    // Pull verified catalog resources so AI recommends real, accessible links!
    const { data: catalog } = await supabase
      .from("learning_resources")
      .select("title, provider, skill_tags, external_url")
      .is("user_id", null)
      .limit(20);

    const catalogText = (catalog ?? [])
      .map(
        (r) =>
          `- ${r.title} (${r.provider}) | Skills: ${(r.skill_tags ?? []).join(", ")} | URL: ${r.external_url}`
      )
      .join("\n");

    const { data: result, model } = await generateStructuredJson({
      systemInstruction: `You are an honest academic and career advisor performing a Skill Gap Analysis for a student.
Strict rules:
- Compare the industry-standard skills required for the target role against ONLY the student's actual verified profile skills and saved resume.
- NEVER fabricate skills or experience the student does not have.
- When recommending resources, prefer exact titles and URLs from the Verified Resource Catalog provided below (set url to null if suggesting a general topic not in the catalog; NEVER invent fake URLs).
- Suggest realistic, practical portfolio projects the student can build to close their gaps.

Return strictly JSON:
{
  "required_skills": ["..."],
  "current_skills": ["..."],
  "strengths": ["..."],
  "skill_gaps": ["..."],
  "recommended_resources": [{ "title": "...", "reason": "...", "url": "exact catalog URL or null" }],
  "recommended_projects": [{ "title": "...", "description": "...", "skills_practiced": ["..."] }]
}`,
      prompt: `Target Role: ${parsed.data.target_role}\n\nVerified Profile Skills: ${profileSkills.join(", ") || "(none recorded yet)"}\nDegree/Course: ${ensured.profile?.degree_type ?? ""} ${ensured.profile?.course_name ?? ""}\nCareer Goals: ${ensured.profile?.career_goals ?? ""}\n\nResume Content:\n${resumeText || "(none saved yet)"}\n\nVerified Resource Catalog:\n${catalogText || "(catalog empty)"}`,
      schema: skillGapSchema,
      temperature: 0.2,
    });

    const { data: saved, error: saveError } = await supabase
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

    if (saveError || !saved) {
      return NextResponse.json(
        { error: "Skill gap analysis completed but could not be saved." },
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
