import type { Metadata } from "next";
import { requireProfilePageSession } from "@/lib/security/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { LearningHubWorkspace } from "@/features/learning/learning-hub-workspace";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type {
  LearningGoal,
  LearningPath,
  LearningProgressEntry,
  LearningResource,
} from "@/types/phase2";

export const metadata: Metadata = {
  title: "Learning Hub",
};

export default async function LearningHubPage() {
  const { userId, userEmail, profile } = await requireProfilePageSession();
  const supabase = await createClient();

  const [resourcesRes, pathsRes, progressRes, goalsRes] = await Promise.all([
    supabase
      .from("learning_resources")
      .select("*")
      .or(`user_id.is.null,user_id.eq.${userId}`)
      .order("is_verified", { ascending: false })
      .order("title", { ascending: true }),
    supabase
      .from("learning_paths")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("learning_progress")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("learning_goals")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
  ]);

  const migrationWarning = isMigrationMissingError(resourcesRes.error)
    ? "Run supabase/migrations/0003_phase2_growth_ecosystem.sql in your Supabase Cloud SQL Editor to enable the Learning Hub and verified resource catalog."
    : null;

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <LearningHubWorkspace
        initialResources={(resourcesRes.data ?? []) as LearningResource[]}
        initialPaths={(pathsRes.data ?? []) as LearningPath[]}
        initialProgress={(progressRes.data ?? []) as LearningProgressEntry[]}
        initialGoals={(goalsRes.data ?? []) as LearningGoal[]}
        migrationWarning={migrationWarning}
      />
    </AppShell>
  );
}
