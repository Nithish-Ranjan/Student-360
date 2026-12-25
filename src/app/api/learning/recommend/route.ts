import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { ensureStudentProfileRow } from "@/lib/security/profile";
import {
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";

const recommendationSchema = z.object({
  summary: z.string().trim().min(10).max(800),
  recommendations: z
    .array(
      z.object({
        resource_id: z.string().nullish(),
        title: z.string().trim().min(1).max(180),
        reason: z.string().trim().min(1).max(400),
        next_step: z.string().trim().min(1).max(300),
      })
    )
    .max(6),
});

export async function POST() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const ensured = await ensureStudentProfileRow(supabase, user);

    const [catalogRes, progressRes, gapsRes] = await Promise.all([
      supabase
        .from("learning_resources")
        .select("id, title, provider, category, skill_tags, difficulty, external_url")
        .is("user_id", null)
        .limit(30),
      supabase
        .from("learning_progress")
        .select("title, status, progress_percent, resource_id")
        .eq("user_id", user.id)
        .limit(30),
      supabase
        .from("skill_gap_analyses")
        .select("target_role, skill_gaps")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(3),
    ]);

    const catalog = catalogRes.data ?? [];
    if (catalog.length === 0) {
      return NextResponse.json(
        { error: "No verified learning resources are available yet. Apply the Phase 2 migration first." },
        { status: 503 }
      );
    }

    const { data, model } = await generateStructuredJson({
      systemInstruction: `You are a practical academic mentor recommending the next best learning steps for a student.
Strict rules:
- Choose recommendations ONLY from the Verified Resource Catalog provided below (return exact resource_id and title).
- Never invent courses, certificates, completion records, or fake URLs.
- Tailor recommendations to the student's actual skills, career goals, recent skill gaps, and incomplete items.

Return strictly JSON:
{
  "summary": "2-sentence overview of why these next steps fit the student",
  "recommendations": [
    { "resource_id": "exact uuid from catalog", "title": "exact title", "reason": "why this fits", "next_step": "specific first action" }
  ]
}`,
      prompt: `Student Profile:
Skills: ${(ensured.profile?.skills ?? []).join(", ") || "(none)"}
Interests: ${(ensured.profile?.interests ?? []).join(", ") || "(none)"}
Goals: ${ensured.profile?.career_goals ?? "(not specified)"}
Course: ${ensured.profile?.degree_type ?? ""} ${ensured.profile?.course_name ?? ""}

Recent Skill Gaps: ${JSON.stringify(gapsRes.data ?? [])}
Current Learning Progress: ${JSON.stringify(progressRes.data ?? [])}

Verified Resource Catalog:
${catalog.map((r) => `- id=${r.id} | ${r.title} (${r.provider}) | ${r.difficulty} | skills=${(r.skill_tags ?? []).join(",")}`).join("\n")}`,
      schema: recommendationSchema,
      temperature: 0.25,
    });

    // Attach verified URLs from DB (never trust LLM-generated URLs)
    const catalogMap = new Map(catalog.map((r) => [r.id, r]));
    const hydrated = data.recommendations
      .map((rec) => {
        const match = rec.resource_id ? catalogMap.get(rec.resource_id) : undefined;
        return match
          ? {
              ...rec,
              provider: match.provider,
              external_url: match.external_url,
              difficulty: match.difficulty,
              verified: true,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return NextResponse.json({
      summary: data.summary,
      recommendations: hydrated,
      model,
    });
  } catch (error) {
    if (error instanceof GeminiStructuredError) {
      return NextResponse.json({ error: error.userMessage }, { status: error.status });
    }
    return handleApiError(error);
  }
}
