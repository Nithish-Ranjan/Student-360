import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";

export interface AuthContext {
  user: User;
  supabase: Awaited<ReturnType<typeof createClient>>;
}

export class AuthorizationError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = "AuthorizationError";
    this.status = status;
  }
}

/**
 * Centralized server-side authentication guard.
 * Never trusts client-provided user IDs. Always verifies the session with Supabase Auth.
 */
export async function requireAuthenticatedUser(): Promise<AuthContext> {
  if (!isServerSupabaseConfigured()) {
    throw new AuthorizationError(
      "Supabase Cloud is not configured in this environment.",
      503
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new AuthorizationError("Authentication required. Please sign in.", 401);
  }

  return { user, supabase };
}

/**
 * Helper to translate authorization errors into safe JSON responses.
 */
export function handleApiError(error: unknown) {
  if (error instanceof AuthorizationError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error("[STUDENT 360 API Error]", error instanceof Error ? error.message : "Unknown error");
  return NextResponse.json(
    { error: "An unexpected error occurred while processing your request." },
    { status: 500 }
  );
}

/**
 * Strip potentially sensitive tokens/passwords before sending text to external AI APIs or logs.
 */
export function containsSensitiveCredential(input: string): boolean {
  const lowered = input.toLowerCase();
  return (
    /\b(password|passcode|pin code|my pin|secret key|api key|bearer\s+[a-z0-9\-_.]+)/i.test(
      lowered
    ) && lowered.length > 6
  );
}
