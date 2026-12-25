import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  GraduationCap,
  Sparkles,
  UserCircle,
} from "lucide-react";
import { requireProfilePageSession } from "@/lib/security/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { computeProfileCompletion } from "@/features/profile/completion";
import { JarvisAccessCard } from "@/features/dashboard/jarvis-access-card";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/alert";
import { formatShortDate, getTimeGreeting } from "@/utils/cn";
import type { StudentTask } from "@/types/database";

export const metadata: Metadata = {
  title: "Dashboard",
};

export default async function DashboardPage() {
  const { userId, userEmail, profile } = await requireProfilePageSession();
  const completion = computeProfileCompletion(profile);
  const firstName = profile.full_name?.trim().split(/\s+/)[0] || "Student";

  const supabase = await createClient();
  const { data: taskRows } = await supabase
    .from("tasks")
    .select("*")
    .eq("user_id", userId)
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(8);

  const tasks = (taskRows ?? []) as StudentTask[];
  const todayIso = new Date().toISOString().slice(0, 10);
  const upcomingDeadlines = tasks.filter(
    (t) => t.status !== "completed" && Boolean(t.due_date)
  );

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <div className="space-y-6">
        {/* Greeting header */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-border-subtle">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
              Personal Workspace · Phase 2
            </p>
            <h1 className="mt-1.5 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em] leading-tight">
              {getTimeGreeting()}, {firstName}
            </h1>
            <p className="mt-1 text-[14.5px] text-ink-muted">
              {profile.college_name
                ? `${profile.course_name ?? "Student"} · ${profile.college_name}`
                : "Complete your student profile to anchor your academic and career ecosystem."}
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            {!profile.onboarding_completed && (
              <Link href="/onboarding">
                <Button variant="primary" size="sm">
                  Resume onboarding
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            )}
            <Link href="/profile">
              <Button variant="outline" size="sm">
                <UserCircle className="h-4 w-4" />
                Edit profile
              </Button>
            </Link>
          </div>
        </section>

        {/* Primary Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left column: profile completion & academic summary */}
          <div className="xl:col-span-7 space-y-5">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Profile readiness</CardTitle>
                  <CardDescription>
                    Accurate academic details power future eligibility matching in
                    Scholarships and Higher Education.
                  </CardDescription>
                </div>
                <Badge variant={completion.percentage === 100 ? "success" : "gold"}>
                  {completion.percentage}% complete
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-canvas-subtle border border-border-subtle">
                  <div
                    className="h-full rounded-full bg-emerald transition-all duration-300"
                    style={{ width: `${completion.percentage}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                  <span>
                    {completion.completedCount} of {completion.totalCount} profile
                    fields saved
                  </span>
                  {completion.missingFields.length > 0 ? (
                    <Link
                      href="/profile"
                      className="font-semibold text-emerald hover:underline underline-offset-4"
                    >
                      Complete {completion.missingFields.length} remaining{" "}
                      {completion.missingFields.length === 1 ? "field" : "fields"}
                    </Link>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-success font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      All core fields saved
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-emerald-soft border border-emerald-border text-emerald">
                    <GraduationCap className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <CardTitle>Academic snapshot</CardTitle>
                    <CardDescription>Saved directly in Supabase</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {profile.college_name || profile.course_name || profile.degree_type ? (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="rounded-[var(--radius-md)] bg-canvas-subtle/60 border border-border-subtle px-4 py-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-subtle">
                        Institution
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-ink">
                        {profile.college_name ?? "Not added yet"}
                      </dd>
                    </div>
                    <div className="rounded-[var(--radius-md)] bg-canvas-subtle/60 border border-border-subtle px-4 py-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-subtle">
                        Course &amp; Degree
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-ink">
                        {profile.course_name ?? "Not added yet"}
                        {profile.degree_type ? (
                          <span className="block text-xs font-normal text-ink-muted mt-0.5">
                            {profile.degree_type}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                    <div className="rounded-[var(--radius-md)] bg-canvas-subtle/60 border border-border-subtle px-4 py-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-subtle">
                        Department
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-ink">
                        {profile.department ?? "Not added yet"}
                      </dd>
                    </div>
                    <div className="rounded-[var(--radius-md)] bg-canvas-subtle/60 border border-border-subtle px-4 py-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-subtle">
                        Timeline
                      </dt>
                      <dd className="mt-1 text-sm font-medium text-ink">
                        {profile.current_academic_year && profile.course_duration_years
                          ? `Year ${profile.current_academic_year} of ${profile.course_duration_years}`
                          : "Not set"}
                        {profile.expected_graduation_year ? (
                          <span className="block text-xs font-normal text-ink-muted mt-0.5">
                            Expected graduation: {profile.expected_graduation_year}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <EmptyState
                    icon={<GraduationCap className="h-5 w-5" />}
                    title="No academic record yet"
                    description="Add your college, degree type, duration, and current academic year so STUDENT 360 can tailor future phases to your exact timeline."
                    action={
                      <Link href="/onboarding">
                        <Button size="sm">Start onboarding</Button>
                      </Link>
                    }
                  />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right column: JARVIS + personal development + Phase 1 tasks */}
          <div className="xl:col-span-5 space-y-5">
            <JarvisAccessCard />

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-gold-soft border border-gold-border text-gold-hover">
                    <Sparkles className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <CardTitle>Skills &amp; goals</CardTitle>
                    <CardDescription>Your personal focus</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {profile.skills.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.skills.slice(0, 10).map((skill) => (
                      <Badge key={skill} variant="emerald">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-ink-muted">
                    No skills added yet. Update your profile to list your core
                    strengths.
                  </p>
                )}

                {profile.career_goals ? (
                  <p className="text-sm text-ink-secondary leading-relaxed border-t border-border-subtle pt-3">
                    {profile.career_goals}
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-canvas-subtle border border-border text-emerald">
                    <CheckSquare className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <CardTitle>Recent tasks &amp; deadlines</CardTitle>
                    <CardDescription>Backed by Supabase</CardDescription>
                  </div>
                </div>
                <Link href="/modules/productivity" className="text-xs font-semibold text-emerald hover:underline">
                  Manage all
                </Link>
              </CardHeader>
              <CardContent>
                {tasks.length > 0 ? (
                  <ul className="divide-y divide-border-subtle">
                    {tasks.slice(0, 5).map((task) => {
                      const overdue =
                        task.status !== "completed" &&
                        Boolean(task.due_date && task.due_date < todayIso);
                      return (
                        <li key={task.id} className="py-2.5 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink truncate">
                              {task.title}
                            </p>
                            <p className="text-xs text-ink-muted">
                              {task.due_date ? `Due ${task.due_date}` : `Added ${formatShortDate(task.created_at)}`}
                            </p>
                          </div>
                          <Badge
                            variant={overdue ? "danger" : "neutral"}
                            className="capitalize shrink-0"
                          >
                            {overdue ? "Overdue" : task.status.replaceAll("_", " ")}
                          </Badge>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <EmptyState
                    icon={<CheckSquare className="h-5 w-5" />}
                    title="No tasks saved yet"
                    description='Ask JARVIS to "create a task" by voice or open Productivity to plan your deadlines.'
                    className="py-7"
                  />
                )}
                {upcomingDeadlines.length > 0 && (
                  <p className="mt-3 pt-3 border-t border-border-subtle text-xs text-ink-muted">
                    {upcomingDeadlines.length} active dated{" "}
                    {upcomingDeadlines.length === 1 ? "deadline" : "deadlines"} tracked.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Quick navigation strip — Phase 2 workspaces */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link href="/modules/resume-career" className="group">
            <Card className="h-full hover:border-emerald-border transition-colors">
              <CardContent className="p-5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink">Resume &amp; Career</p>
                  <p className="text-xs text-ink-muted">
                    Builder, AI review, JD matcher &amp; skill gaps
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-ink-subtle group-hover:text-emerald transition-colors shrink-0" />
              </CardContent>
            </Card>
          </Link>
          <Link href="/modules/learning" className="group">
            <Card className="h-full hover:border-emerald-border transition-colors">
              <CardContent className="p-5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink">Learning Hub</p>
                  <p className="text-xs text-ink-muted">
                    Roadmaps, progress &amp; verified resources
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-ink-subtle group-hover:text-emerald transition-colors shrink-0" />
              </CardContent>
            </Card>
          </Link>
          <Link href="/modules/projects" className="group">
            <Card className="h-full hover:border-emerald-border transition-colors">
              <CardContent className="p-5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink">Projects &amp; Portfolio</p>
                  <p className="text-xs text-ink-muted">
                    GitHub OAuth &amp; public portfolio
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-ink-subtle group-hover:text-emerald transition-colors shrink-0" />
              </CardContent>
            </Card>
          </Link>
          <Link href="/modules/productivity" className="group">
            <Card className="h-full hover:border-emerald-border transition-colors">
              <CardContent className="p-5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ink">Productivity</p>
                  <p className="text-xs text-ink-muted">
                    Tasks, deadlines, schedule &amp; focus timer
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-ink-subtle group-hover:text-emerald transition-colors shrink-0" />
              </CardContent>
            </Card>
          </Link>
        </section>
      </div>
    </AppShell>
  );
}
