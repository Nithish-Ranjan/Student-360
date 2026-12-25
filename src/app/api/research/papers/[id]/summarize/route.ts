import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";

const summarySchema = z.object({
  plain_explanation: z.string().trim().min(10).max(1200),
  key_contributions: z.array(z.string().trim().min(1).max(240)).max(5).default([]),
  potential_research_gaps: z.array(z.string().trim().min(1).max(240)).max(4).default([]),
});

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { user, supabase } = await requireAuthenticatedUser();

    const { data: paper, error: readErr } = await supabase
      .from("research_papers")
      .select("id, title, authors, abstract, venue, published_date, doi, ai_summary, ai_summary_model")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (readErr || !paper) {
      return NextResponse.json({ error: "Saved paper not found." }, { status: 404 });
    }

    // Reuse cached AI explanation if already generated (saves Gemini tokens!)
    if (paper.ai_summary) {
      return NextResponse.json({
        paper,
        cached: true,
        aiGenerated: true,
      });
    }

    if (!paper.abstract || paper.abstract.trim().length < 25) {
      return NextResponse.json(
        {
          error:
            "This publication has no abstract metadata from the source provider, so an AI explanation cannot be grounded reliably.",
        },
        { status: 422 }
      );
    }

    try {
      const { data: out, model } = await generateStructuredJson({
        scope: "general",
        maxOutputTokens: 550,
        temperature: 0.15,
        dedupKey: `paper_sum:${paper.id}`,
        systemInstruction:
          "Explain ONLY the provided real paper abstract for a university student. Never invent citations, authors, DOIs, results, or dates. Label suggestions honestly. Return JSON: {plain_explanation, key_contributions:[], potential_research_gaps:[]}.",
        prompt: `Title: ${paper.title}\nVenue: ${paper.venue ?? "Unknown"}\nDate: ${paper.published_date ?? "Unknown"}\nAbstract:\n${paper.abstract.slice(0, 2600)}`,
        schema: summarySchema,
      });

      const formatted = [
        `AI-Generated Explanation (based solely on retrieved abstract):`,
        out.plain_explanation,
        out.key_contributions.length > 0
          ? `\nKey points:\n- ${out.key_contributions.join("\n- ")}`
          : "",
        out.potential_research_gaps.length > 0
          ? `\nPossible directions to explore (AI suggestions):\n- ${out.potential_research_gaps.join("\n- ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      const { data: updated, error: updErr } = await supabase
        .from("research_papers")
        .update({ ai_summary: formatted, ai_summary_model: model })
        .eq("id", paper.id)
        .eq("user_id", user.id)
        .select("*")
        .single();

      if (updErr || !updated) {
        return NextResponse.json({ error: "Could not save AI explanation." }, { status: 500 });
      }
      return NextResponse.json({ paper: updated, cached: false, aiGenerated: true });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof GeminiStructuredError
              ? err.userMessage
              : "Gemini is currently unavailable. Your paper metadata and personal notes remain accessible.",
        },
        { status: 503 }
      );
    }
  } catch (error) {
    return handleApiError(error);
  }
}
