import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  getDecryptedGitHubToken,
  githubFetch,
  isGitHubOAuthConfigured,
  type GitHubApiRepo,
} from "@/lib/github/client";

export async function GET() {
  try {
    const { user } = await requireAuthenticatedUser();
    if (!isGitHubOAuthConfigured()) {
      return NextResponse.json(
        { error: "GitHub OAuth is not configured on the server yet.", configured: false },
        { status: 503 }
      );
    }

    const token = await getDecryptedGitHubToken(user.id);
    if (!token) {
      return NextResponse.json(
        { error: "Connect your GitHub account first to view your repositories.", connected: false },
        { status: 400 }
      );
    }

    const reposRes = await githubFetch<GitHubApiRepo[]>(
      "/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator",
      token
    );

    if (!reposRes.ok) {
      return NextResponse.json({ error: reposRes.error }, { status: reposRes.status === 401 ? 401 : 502 });
    }

    const sanitized = reposRes.data.map((r) => ({
      repo_id: r.id,
      name: r.name,
      full_name: r.full_name,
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
    }));

    return NextResponse.json({ repos: sanitized });
  } catch (error) {
    return handleApiError(error);
  }
}
