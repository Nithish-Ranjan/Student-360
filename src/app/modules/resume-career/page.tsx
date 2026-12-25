import type { Metadata } from "next";
import { requireProfilePageSession } from "@/lib/security/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { ResumeCareerWorkspace } from "@/features/career/resume-career-workspace";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type {
  JobMatchRecord,
  ResumeAnalysisRecord,
  SkillGapAnalysisRecord,
  StudentResume,
} from "@/types/phase2";

export const metadata: Metadata = {
  title: "Resume & Career",
};

export default async function ResumeCareerPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; action?: string }>;
}) {
  const { userId, userEmail, profile } = await requireProfilePageSession();
  const params = await searchParams;
  const supabase = await createClient();

  const [resumesRes, analysesRes, matchesRes, gapsRes] = await Promise.all([
    supabase
      .from("resumes")
      .select("*")
      .eq("user_id", userId)
      .order("is_primary", { ascending: false })
      .order("updated_at", { ascending: false }),
    supabase
      .from("resume_analyses")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("job_matches")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("skill_gap_analyses")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const migrationWarning = isMigrationMissingError(resumesRes.error)
    ? "Run supabase/migrations/0003_phase2_growth_ecosystem.sql in your Supabase Cloud SQL Editor to enable Resume & Career persistence."
    : null;

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <ResumeCareerWorkspace
        profile={profile}
        initialResumes={(resumesRes.data ?? []) as StudentResume[]}
        initialAnalyses={(analysesRes.data ?? []) as ResumeAnalysisRecord[]}
        initialMatches={(matchesRes.data ?? []) as JobMatchRecord[]}
        initialGaps={(gapsRes.data ?? []) as SkillGapAnalysisRecord[]}
        initialTab={params.tab}
        initialAction={params.action}
        migrationWarning={migrationWarning}
      />
    </AppShell>
  );
}
