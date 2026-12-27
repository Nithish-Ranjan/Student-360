import { createAdminClient, isAdminSupabaseConfigured } from "@/lib/supabase/admin";
import { decryptSecret, isTokenEncryptionConfigured } from "@/lib/security/crypto";

export function isGitHubOAuthConfigured(): boolean {
  const clientId = process.env.GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_CLIENT_SECRET?.trim();
  return Boolean(
    clientId &&
      clientSecret &&
      !clientId.includes("your-github-") &&
      !clientSecret.includes("your-github-") &&
      isTokenEncryptionConfigured() &&
      isAdminSupabaseConfigured()
  );
}

export function getGitHubConfigIssues(): string[] {
  const missing: string[] = [];
  if (!process.env.GITHUB_CLIENT_ID?.trim() || process.env.GITHUB_CLIENT_ID.includes("your-")) {
    missing.push("GITHUB_CLIENT_ID");
  }
  if (!process.env.GITHUB_CLIENT_SECRET?.trim() || process.env.GITHUB_CLIENT_SECRET.includes("your-")) {
    missing.push("GITHUB_CLIENT_SECRET");
  }
  if (!isTokenEncryptionConfigured()) {
    missing.push("GITHUB_TOKEN_ENCRYPTION_KEY (min 16 chars)");
  }
  if (!isAdminSupabaseConfigured()) {
    missing.push("SUPABASE_SERVICE_ROLE_KEY (server-only token vault)");
  }
  return missing;
}

export function getGitHubCallbackUrl(origin: string): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit && /^https?:\/\//i.test(explicit)) {
    const isLocalExplicit = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(explicit);
    const isRemoteOrigin = !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
    if (!(isLocalExplicit && isRemoteOrigin)) {
      return `${explicit.replace(/\/+$/, "")}/api/github/callback`;
    }
  }
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd && !origin.includes("localhost")) {
    return `https://${vercelProd.replace(/^https?:\/\//i, "").replace(/\/+$/, "")}/api/github/callback`;
  }
  return `${origin.replace(/\/+$/, "")}/api/github/callback`;
}

/**
 * Retrieves and decrypts the authenticated user's GitHub OAuth access token
 * strictly on the server via the service-role vault table.
 * NEVER return this token to the client or log it.
 */
export async function getDecryptedGitHubToken(userId: string): Promise<string | null> {
  if (!isAdminSupabaseConfigured() || !isTokenEncryptionConfigured()) {
    return null;
  }
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("github_oauth_tokens")
    .select("access_token_ciphertext")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data?.access_token_ciphertext) {
    return null;
  }

  return decryptSecret(data.access_token_ciphertext);
}

export interface GitHubApiRepo {
  id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  homepage: string | null;
  language: string | null;
  topics?: string[];
  private: boolean;
  stargazers_count: number;
  forks_count: number;
  default_branch: string;
  pushed_at: string | null;
}

export async function githubFetch<T>(
  path: string,
  accessToken: string
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "STUDENT-360-App",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const errMsg =
      res.status === 401
        ? "GitHub authorization expired or was revoked. Please reconnect GitHub."
        : res.status === 403
        ? "GitHub refused access to this resource (rate limit or permission scope)."
        : res.status === 404
        ? "Repository not found or not accessible with your current GitHub permissions."
        : `GitHub API returned HTTP ${res.status}.`;
    return { ok: false, status: res.status, error: errMsg };
  }

  const data = (await res.json()) as T;
  return { ok: true, data };
}
