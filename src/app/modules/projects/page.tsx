import type { Metadata } from "next";
import { requireProfilePageSession } from "@/lib/security/session";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/layout/app-shell";
import { ProjectsPortfolioWorkspace } from "@/features/projects/projects-portfolio-workspace";
import {
  getGitHubConfigIssues,
  isGitHubOAuthConfigured,
} from "@/lib/github/client";
import { isMigrationMissingError } from "@/features/phase2/validation";
import type {
  GitHubConnection,
  GitHubSelectedRepo,
  PortfolioSettings,
  ProjectAttachment,
  StudentProject,
} from "@/types/phase2";

export const metadata: Metadata = {
  title: "Projects & Portfolio",
};

export default async function ProjectsPortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; github?: string; github_error?: string }>;
}) {
  const { userId, userEmail, profile } = await requireProfilePageSession();
  const params = await searchParams;
  const supabase = await createClient();

  const [projectsRes, ghConnRes, ghReposRes, portfolioRes] = await Promise.all([
    supabase
      .from("student_projects")
      .select("*")
      .eq("user_id", userId)
      .order("is_featured", { ascending: false })
      .order("updated_at", { ascending: false }),
    supabase
      .from("github_connections")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("github_selected_repos")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false }),
    supabase
      .from("portfolio_settings")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const projects = await Promise.all(
    ((projectsRes.data ?? []) as StudentProject[]).map(async (proj) => {
      const atts = Array.isArray(proj.attachments) ? (proj.attachments as ProjectAttachment[]) : [];
      if (atts.length === 0) return proj;
      const hydrated = await Promise.all(
        atts.map(async (att) => {
          const { data: signed } = await supabase.storage
            .from("project-assets")
            .createSignedUrl(att.path, 3600);
          return { ...att, signed_url: signed?.signedUrl ?? null };
        })
      );
      return { ...proj, attachments: hydrated };
    })
  );

  const prefix = (userEmail.split("@")[0] ?? "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  const suggestedSlug = `${prefix || "student"}-${userId.replace(/-/g, "").slice(0, 6)}`;

  const githubConfigured = isGitHubOAuthConfigured();
  const githubMissing = githubConfigured ? [] : getGitHubConfigIssues();

  const githubBanner = params.github === "connected"
    ? { variant: "success" as const, text: "GitHub connected securely! You can now load and analyze your repositories." }
    : params.github_error
    ? { variant: "danger" as const, text: params.github_error }
    : null;

  const migrationWarning = isMigrationMissingError(projectsRes.error)
    ? "Run supabase/migrations/0003_phase2_growth_ecosystem.sql and 0004_phase2_storage_projects.sql in Supabase Cloud to enable Projects, GitHub, and Portfolio persistence."
    : null;

  return (
    <AppShell userName={profile.full_name} userEmail={userEmail}>
      <ProjectsPortfolioWorkspace
        profile={profile}
        initialProjects={projects}
        initialGithubConfigured={githubConfigured}
        initialGithubMissing={githubMissing}
        initialGithubConnection={(ghConnRes.data ?? null) as GitHubConnection | null}
        initialSelectedRepos={(ghReposRes.data ?? []) as GitHubSelectedRepo[]}
        initialPortfolio={(portfolioRes.data ?? null) as PortfolioSettings | null}
        suggestedSlug={suggestedSlug}
        initialTab={params.tab}
        githubBanner={githubBanner}
        migrationWarning={migrationWarning}
      />
    </AppShell>
  );
}
