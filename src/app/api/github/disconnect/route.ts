import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { createAdminClient, isAdminSupabaseConfigured } from "@/lib/supabase/admin";

export async function POST() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();

    if (isAdminSupabaseConfigured()) {
      const admin = createAdminClient();
      await admin.from("github_oauth_tokens").delete().eq("user_id", user.id);
    }

    await supabase.from("github_connections").delete().eq("user_id", user.id);

    return NextResponse.json({ disconnected: true });
  } catch (error) {
    return handleApiError(error);
  }
}
