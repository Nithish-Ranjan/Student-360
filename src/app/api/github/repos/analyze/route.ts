import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  getDecryptedGitHubToken,
  githubFetch,
  type GitHubApiRepo,
} from "@/lib/github/client";
import {
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";

const analyzeSchema = z.object({
  selected_repo_id: z.string().uuid(),
});

const repoAnalysisOutputSchema = z.object({
  technologies: z.array(z.string().trim().min(1).max(60)).max(25),
  architecture_notes: z.string().trim().min(5).max(1200),
  strengths: z.array(z.string().trim().min(1).max(300)).max(10),
  improvements: z.array(z.string().trim().min(1).max(300)).max(10),
  summary: z.string().trim().min(15).max(900),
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

    const parsed = analyzeSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid repository selection ID." }, { status: 400 });
    }

    const { data: selected } = await supabase
      .from("github_selected_repos")
      .select("*")
      .eq("id", parsed.data.selected_repo_id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!selected) {
      return NextResponse.json({ error: "Selected repository not found." }, { status: 404 });
    }

    const token = await getDecryptedGitHubToken(user.id);
    if (!token) {
      return NextResponse.json(
        { error: "GitHub is not connected. Reconnect your account to analyze repositories." },
        { status: 400 }
      );
    }

    // Fetch real metadata, languages, root contents, and README from GitHub
    const [repoRes, langsRes, contentsRes, readmeRes] = await Promise.all([
      githubFetch<GitHubApiRepo>(`/repos/${selected.full_name}`, token),
      githubFetch<Record<string, number>>(`/repos/${selected.full_name}/languages`, token),
      githubFetch<{ name: string; type: string }[]>(`/repos/${selected.full_name}/contents`, token),
      githubFetch<{ content?: string; encoding?: string }>(`/repos/${selected.full_name}/readme`, token),
    ]);

    if (!repoRes.ok) {
      return NextResponse.json({ error: repoRes.error }, { status: 502 });
    }

    const languages = langsRes.ok ? Object.keys(langsRes.data) : [];
    const rootFiles = contentsRes.ok
      ? contentsRes.data.slice(0, 40).map((f) => `${f.type}: ${f.name}`)
      : [];
    let readmeSnippet = "";
    if (readmeRes.ok && readmeRes.data.content && readmeRes.data.encoding === "base64") {
      readmeSnippet = Buffer.from(readmeRes.data.content, "base64")
        .toString("utf8")
        .slice(0, 3500);
    }

    const { data: analysis, model } = await generateStructuredJson({
      systemInstruction: `You are a senior software engineer reviewing a student's ACTUAL GitHub repository metadata and README.
Strict rules:
- Ground every observation strictly in the repository metadata, languages, root files, and README snippet provided.
- NEVER claim to have audited source files that were not provided.
- Produce a clear, honest portfolio-ready project summary, detected technologies, architecture notes, strengths, and concrete improvement suggestions.

Return strictly JSON:
{
  "technologies": ["..."],
  "architecture_notes": "...",
  "strengths": ["..."],
  "improvements": ["..."],
  "summary": "2-4 sentence factual portfolio summary"
}`,
      prompt: `Repository: ${repoRes.data.full_name} (${repoRes.data.private ? "Private" : "Public"})
Description: ${repoRes.data.description ?? "(none)"}
Topics: ${(repoRes.data.topics ?? []).join(", ") || "(none)"}
Languages: ${languages.join(", ") || repoRes.data.language || "(unknown)"}
Root entries: ${rootFiles.join(", ") || "(unavailable)"}
README excerpt:\n${readmeSnippet || "(no README found)"}`,
      schema: repoAnalysisOutputSchema,
      temperature: 0.2,
    });

    const payload = {
      ...analysis,
      model_used: model,
    };

    const { data: updated, error: updateError } = await supabase
      .from("github_selected_repos")
      .update({
        description: repoRes.data.description,
        language: repoRes.data.language,
        topics: repoRes.data.topics ?? [],
        stargazers_count: repoRes.data.stargazers_count,
        forks_count: repoRes.data.forks_count,
        pushed_at: repoRes.data.pushed_at,
        analysis_json: payload,
        ai_summary: analysis.summary,
        analyzed_at: new Date().toISOString(),
      })
      .eq("id", selected.id)
      .eq("user_id", user.id)
      .select("*")
      .single();

    if (updateError || !updated) {
      return NextResponse.json(
        { error: "Analysis completed but could not be saved to Supabase." },
        { status: 500 }
      );
    }

    return NextResponse.json({ repo: updated, verified: true });
  } catch (error) {
    if (error instanceof GeminiStructuredError) {
      return NextResponse.json({ error: error.userMessage }, { status: error.status });
    }
    return handleApiError(error);
  }
}
