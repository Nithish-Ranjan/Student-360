import type { Metadata } from "next";
import { requireProfilePageSession } from "@/lib/security/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { OpportunitiesWorkspace } from "@/features/opportunities/opportunities-workspace";
import { computeOpportunityRelevance } from "@/lib/phase3/eligibility";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type { ResumeContent } from "@/types/phase2";
import type { Opportunity, OpportunityApplication } from "@/types/phase3";

export const metadata: Metadata = {
  title: "Opportunities",
};

export default async function OpportunitiesPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; tab?: string }>;
}) {
  const { userId, userEmail, profile } = await requireProfilePageSession();
  const { type, tab } = await searchParams;
  const supabase = await createClient();

  const [resumeRes, oppRes, appsRes] = await Promise.all([
    supabase
      .from("resumes")
      .select("content")
      .eq("user_id", userId)
      .order("is_primary", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("opportunities")
      .select("*")
      .or(`user_id.is.null,user_id.eq.${userId}`)
      .order("deadline_date", { ascending: true, nullsFirst: false })
      .order("title", { ascending: true }),
    supabase
      .from("opportunity_applications")
      .select("*, opportunity:opportunities(*)")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
  ]);

  const migrationWarning = isMigrationMissingError(oppRes.error)
    ? "Run supabase/migrations/0007_phase3_opportunities_higher_ed.sql in your Supabase Cloud SQL Editor to enable Opportunities."
    : null;

  const resumeContent = (resumeRes.data?.content as ResumeContent | null) ?? null;
  const skillPool = Array.from(
    new Set([
      ...(profile.skills ?? []),
      ...(resumeContent?.technical_skills ?? []),
      ...(resumeContent?.soft_skills ?? []),
    ])
  );

  const opportunities = ((oppRes.data ?? []) as Opportunity[]).map((op) => ({
    ...op,
    relevance: computeOpportunityRelevance(
      skillPool,
      op.required_skills ?? [],
      profile.interests ?? [],
      `${op.title} ${op.organization} ${op.description}`
    ),
  }));

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <OpportunitiesWorkspace
        initialOpportunities={opportunities}
        initialApplications={(appsRes.data ?? []) as OpportunityApplication[]}
        initialType={type}
        initialTab={tab}
        migrationWarning={migrationWarning}
      />
    </AppShell>
  );
}
