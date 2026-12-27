import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/lib/config/app-url";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  getGitHubCallbackUrl,
  getGitHubConfigIssues,
  isGitHubOAuthConfigured,
} from "@/lib/github/client";
import { createSignedOAuthState } from "@/lib/security/crypto";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const origin = getRequestOrigin(request);
    const { user } = await requireAuthenticatedUser();

    if (!isGitHubOAuthConfigured()) {
      const missing = getGitHubConfigIssues().join(",");
      return NextResponse.redirect(
        `${origin}/modules/projects?tab=github&github_error=${encodeURIComponent(
          `GitHub OAuth is not configured on the server yet. Missing: ${missing}`
        )}`
      );
    }

    const includePrivate = searchParams.get("private") === "1";
    // Minimal necessary scope: read:user + public_repo by default; repo only if explicitly requested
    const scope = includePrivate ? "read:user repo" : "read:user public_repo";
    const state = createSignedOAuthState(user.id);
    const redirectUri = getGitHubCallbackUrl(origin);

    const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
    authorizeUrl.searchParams.set("client_id", process.env.GITHUB_CLIENT_ID!.trim());
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", scope);
    authorizeUrl.searchParams.set("state", state);

    const response = NextResponse.redirect(authorizeUrl.toString());
    response.cookies.set("s360_gh_state", state, {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/api/github/callback",
      maxAge: 600,
    });
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
