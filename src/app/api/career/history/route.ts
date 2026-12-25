import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const [analysesRes, matchesRes, gapsRes] = await Promise.all([
      supabase
        .from("resume_analyses")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("job_matches")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("skill_gap_analyses")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    return NextResponse.json({
      analyses: analysesRes.data ?? [],
      matches: matchesRes.data ?? [],
      skillGaps: gapsRes.data ?? [],
    });
  } catch (error) {
    return handleApiError(error);
  }
}
