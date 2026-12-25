import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { getDecryptedGitHubToken, githubFetch, type GitHubApiRepo } from "@/lib/github/client";

const selectSchema = z.object({
  full_name: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/, "Invalid repository name format."),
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
    const parsed = selectSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid repository identifier." }, { status: 400 });
    }

    const token = await getDecryptedGitHubToken(user.id);
    if (!token) {
      return NextResponse.json({ error: "GitHub is not connected." }, { status: 400 });
    }

    // Re-fetch authoritative metadata directly from GitHub so nothing is fabricated
    const repoRes = await githubFetch<GitHubApiRepo>(
      `/repos/${parsed.data.full_name}`,
      token
    );
    if (!repoRes.ok) {
      return NextResponse.json({ error: repoRes.error }, { status: repoRes.status === 404 ? 404 : 502 });
    }

    const r = repoRes.data;
    const { data, error } = await supabase
      .from("github_selected_repos")
      .upsert(
        {
          user_id: user.id,
          repo_id: r.id,
          full_name: r.full_name,
          name: r.name,
          description: r.description,
          html_url: r.html_url,
          homepage: r.homepage,
          language: r.language,
          topics: r.topics ?? [],
          is_private: r.private,
          stargazers_count: r.stargazers_count,
          forks_count: r.forks_count,
          default_branch: r.default_branch,
          pushed_at: r.pushed_at,
        },
        { onConflict: "user_id,repo_id" }
      )
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "Failed to save selected repository." }, { status: 500 });
    }

    return NextResponse.json({ repo: data, verified: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id || !z.string().uuid().safeParse(id).success) {
      return NextResponse.json({ error: "Invalid repository selection ID." }, { status: 400 });
    }
    const { error } = await supabase
      .from("github_selected_repos")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: "Failed to remove repository." }, { status: 500 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
