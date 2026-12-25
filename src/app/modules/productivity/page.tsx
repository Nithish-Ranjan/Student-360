import type { Metadata } from "next";
import { requireProfilePageSession } from "@/lib/security/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { ProductivityWorkspace } from "@/features/productivity/productivity-workspace";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type { StudentTask } from "@/types/database";
import type { FocusSession, ScheduleEntry } from "@/types/phase2";

export const metadata: Metadata = {
  title: "Productivity",
};

export default async function ProductivityPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; autostart?: string }>;
}) {
  const { userId, userEmail, profile } = await requireProfilePageSession();
  const params = await searchParams;
  const supabase = await createClient();

  const [tasksRes, schedRes, focusRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .eq("user_id", userId)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("schedule_entries")
      .select("*")
      .eq("user_id", userId)
      .order("entry_date", { ascending: true })
      .order("start_time", { ascending: true }),
    supabase
      .from("focus_sessions")
      .select("*")
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(50),
  ]);

  const migrationWarning =
    isMigrationMissingError(schedRes.error) || isMigrationMissingError(focusRes.error)
      ? "Run supabase/migrations/0003_phase2_growth_ecosystem.sql in Supabase Cloud to enable Schedules, Focus Timer, and extended Task priorities."
      : null;

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <ProductivityWorkspace
        initialTasks={(tasksRes.data ?? []) as StudentTask[]}
        initialSchedules={(schedRes.data ?? []) as ScheduleEntry[]}
        initialFocusSessions={(focusRes.data ?? []) as FocusSession[]}
        initialTab={params.tab}
        autoStartFocus={params.autostart === "1"}
        migrationWarning={migrationWarning}
      />
    </AppShell>
  );
}
