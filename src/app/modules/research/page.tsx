import type { Metadata } from "next";
import { requireProfilePageSession } from "@/lib/security/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { ResearchWorkspace } from "@/features/research/research-workspace";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type {
  ResearchCollection,
  ResearchIdea,
  SavedResearchPaper,
} from "@/types/phase3";

export const metadata: Metadata = {
  title: "Research & Innovation",
};

export default async function ResearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { userId, userEmail, profile } = await requireProfilePageSession();
  const { q } = await searchParams;
  const supabase = await createClient();

  const [papersRes, colsRes, ideasRes] = await Promise.all([
    supabase
      .from("research_papers")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("research_collections")
      .select("*")
      .eq("user_id", userId)
      .order("name", { ascending: true }),
    supabase
      .from("research_ideas")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
  ]);

  const migrationWarning = isMigrationMissingError(papersRes.error)
    ? "Run supabase/migrations/0007_phase3_opportunities_higher_ed.sql in your Supabase Cloud SQL Editor to save papers, collections, and research ideas."
    : null;

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <ResearchWorkspace
        initialPapers={(papersRes.data ?? []) as SavedResearchPaper[]}
        initialCollections={(colsRes.data ?? []) as ResearchCollection[]}
        initialIdeas={(ideasRes.data ?? []) as ResearchIdea[]}
        initialQuery={q}
        migrationWarning={migrationWarning}
      />
    </AppShell>
  );
}
