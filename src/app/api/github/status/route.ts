import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { getGitHubConfigIssues, isGitHubOAuthConfigured } from "@/lib/github/client";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const configured = isGitHubOAuthConfigured();
    const missingConfig = configured ? [] : getGitHubConfigIssues();

    const { data: connection } = await supabase
      .from("github_connections")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    return NextResponse.json({
      configured,
      missingConfig,
      connected: Boolean(connection),
      connection: connection ?? null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
