import type { Metadata } from "next";
import { requireProfilePageSession } from "@/lib/security/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import {
  HigherEducationLocked,
  HigherEducationWorkspace,
} from "@/features/higher-education/higher-education-workspace";
import { checkHigherEducationEligibility } from "@/lib/phase3/eligibility";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type { HigherEdApplication, HigherEdProgram } from "@/types/phase3";

export const metadata: Metadata = {
  title: "Higher Education",
};

export default async function HigherEducationPage() {
  const { userId, userEmail, profile } = await requireProfilePageSession();
  const eligibility = checkHigherEducationEligibility(profile);

  // Strict server-side authorization: NEVER query Higher Ed tables when locked!
  if (!eligibility.unlocked) {
    return (
      <AppShell userName={profile.full_name} userEmail={userEmail}>
        <HigherEducationLocked eligibility={eligibility} />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const [progsRes, appsRes] = await Promise.all([
    supabase
      .from("higher_ed_programs")
      .select("*")
      .or(`user_id.is.null,user_id.eq.${userId}`)
      .order("entry_type", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("higher_ed_applications")
      .select("*, program:higher_ed_programs(*)")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
  ]);

  const migrationWarning = isMigrationMissingError(progsRes.error)
    ? "Run supabase/migrations/0007_phase3_opportunities_higher_ed.sql in your Supabase Cloud SQL Editor to enable Higher Education planning."
    : null;

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <HigherEducationWorkspace
        eligibility={eligibility}
        initialPrograms={(progsRes.data ?? []) as HigherEdProgram[]}
        initialApplications={(appsRes.data ?? []) as HigherEdApplication[]}
        migrationWarning={migrationWarning}
      />
    </AppShell>
  );
}
