import { createClient } from "@supabase/supabase-js";

export function isAdminSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(
    url &&
      serviceKey &&
      url.startsWith("https://") &&
      !url.includes("your-project-ref") &&
      !serviceKey.includes("your-supabase-") &&
      serviceKey.trim().length > 32
  );
}

/**
 * Server-only Supabase admin client (bypasses RLS).
 * STRICTLY reserved for encrypted server-only vaults such as github_oauth_tokens.
 * Never import this file from any client component.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey || !isAdminSupabaseConfigured()) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not configured. Add it to .env.local to enable server-only token storage."
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
