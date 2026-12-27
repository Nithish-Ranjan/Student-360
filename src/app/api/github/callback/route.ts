import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/lib/config/app-url";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getGitHubCallbackUrl,
  githubFetch,
  isGitHubOAuthConfigured,
} from "@/lib/github/client";
import { encryptSecret, verifySignedOAuthState } from "@/lib/security/crypto";

function redirectWithError(origin: string, message: string) {
  const res = NextResponse.redirect(
    `${origin}/modules/projects?tab=github&github_error=${encodeURIComponent(message)}`
  );
  res.cookies.delete({ name: "s360_gh_state", path: "/api/github/callback" });
  return res;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = getRequestOrigin(request);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const ghError = searchParams.get("error");

  if (ghError) {
    return redirectWithError(origin, "GitHub authorization was cancelled or denied.");
  }
  if (!code || !state) {
    return redirectWithError(origin, "Missing GitHub OAuth code or state parameter.");
  }
  if (!isGitHubOAuthConfigured()) {
    return redirectWithError(origin, "GitHub OAuth is not configured on the server.");
  }

  try {
    const { user } = await requireAuthenticatedUser();
    const cookieStore = await cookies();
    const storedState = cookieStore.get("s360_gh_state")?.value;

    if (!storedState || storedState !== state || !verifySignedOAuthState(state, user.id)) {
      return redirectWithError(origin, "Invalid or expired GitHub OAuth state. Please try again.");
    }

    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID!.trim(),
        client_secret: process.env.GITHUB_CLIENT_SECRET!.trim(),
        code,
        redirect_uri: getGitHubCallbackUrl(origin),
      }),
    });

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      token_type?: string;
      scope?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      return redirectWithError(
        origin,
        tokenJson.error_description ?? "Failed to exchange GitHub authorization code."
      );
    }

    const profileRes = await githubFetch<{
      id: number;
      login: string;
      name: string | null;
      avatar_url: string | null;
      html_url: string | null;
    }>("/user", tokenJson.access_token);

    if (!profileRes.ok) {
      return redirectWithError(origin, profileRes.error);
    }

    const admin = createAdminClient();
    const ciphertext = encryptSecret(tokenJson.access_token);

    // Store encrypted token in server-only vault table (ZERO client RLS policies)
    const { error: tokenDbError } = await admin.from("github_oauth_tokens").upsert(
      {
        user_id: user.id,
        access_token_ciphertext: ciphertext,
        token_type: tokenJson.token_type ?? "bearer",
        scope: tokenJson.scope ?? null,
      },
      { onConflict: "user_id" }
    );

    if (tokenDbError) {
      return redirectWithError(
        origin,
        "Could not store GitHub connection securely. Ensure Phase 2 SQL migrations are applied."
      );
    }

    // Store non-sensitive connection metadata (readable by owning user via RLS)
    const { error: metaError } = await admin.from("github_connections").upsert(
      {
        user_id: user.id,
        github_user_id: profileRes.data.id,
        github_login: profileRes.data.login,
        github_name: profileRes.data.name,
        avatar_url: profileRes.data.avatar_url,
        profile_url: profileRes.data.html_url,
        scope: tokenJson.scope ?? null,
        connected_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );

    if (metaError) {
      await admin.from("github_oauth_tokens").delete().eq("user_id", user.id);
      return redirectWithError(origin, "Failed to save GitHub account metadata.");
    }

    const res = NextResponse.redirect(`${origin}/modules/projects?tab=github&github=connected`);
    res.cookies.delete({ name: "s360_gh_state", path: "/api/github/callback" });
    return res;
  } catch {
    return redirectWithError(origin, "Authentication required before connecting GitHub.");
  }
}
