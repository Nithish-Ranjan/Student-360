import type { Metadata } from "next";
import { requireProfilePageSession } from "@/lib/security/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { ScholarshipsWorkspace } from "@/features/scholarships/scholarships-workspace";
import { evaluateScholarshipEligibility } from "@/lib/phase3/eligibility";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type { Scholarship, ScholarshipApplication } from "@/types/phase3";

export const metadata: Metadata = {
  title: "Scholarships & Government Schemes",
};

export default async function ScholarshipsPage() {
  const { userId, userEmail, profile } = await requireProfilePageSession();
  const supabase = await createClient();

  const [schRes, appsRes] = await Promise.all([
    supabase
      .from("scholarships")
      .select("*")
      .or(`user_id.is.null,user_id.eq.${userId}`)
      .order("deadline_date", { ascending: true, nullsFirst: false })
      .order("name", { ascending: true }),
    supabase
      .from("scholarship_applications")
      .select("*, scholarship:scholarships(*)")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
  ]);

  const migrationWarning = isMigrationMissingError(schRes.error)
    ? "Run supabase/migrations/0007_phase3_opportunities_higher_ed.sql in your Supabase Cloud SQL Editor to enable Scholarships & Government Schemes."
    : null;

  const scholarships = ((schRes.data ?? []) as Scholarship[]).map((s) => ({
    ...s,
    eligibility: evaluateScholarshipEligibility(profile, s),
  }));

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <ScholarshipsWorkspace
        initialScholarships={scholarships}
        initialApplications={(appsRes.data ?? []) as ScholarshipApplication[]}
        migrationWarning={migrationWarning}
      />
    </AppShell>
  );
}
