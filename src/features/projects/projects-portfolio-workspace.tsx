"use client";

import * as React from "react";
import Link from "next/link";
import {
  Check,
  ExternalLink,
  FolderKanban,
  Github,
  Globe,
  Lock,
  Paperclip,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import type { StudentProfile } from "@/types/database";
import type {
  GitHubConnection,
  GitHubSelectedRepo,
  PortfolioSettings,
  PortfolioTheme,
  ProjectStatus,
  StudentProject,
} from "@/types/phase2";
import { TabsBar } from "@/components/ui/tabs";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Alert, EmptyState } from "@/components/ui/alert";
import { AvatarFanOut } from "@/components/ui/motion";
import { getInitials, parseCommaList } from "@/utils/cn";

type ProjectsTab = "projects" | "github" | "portfolio";

interface LiveGitHubRepo {
  repo_id: number;
  name: string;
  full_name: string;
  description: string | null;
  html_url: string;
  language: string | null;
  is_private: boolean;
  stargazers_count: number;
  forks_count: number;
}

const CATEGORIES = [
  "Web Application",
  "Mobile App",
  "AI / Machine Learning",
  "Data Science",
  "Systems / Backend",
  "Hardware / IoT",
  "Research Project",
  "Open Source",
  "Other",
];

export function ProjectsPortfolioWorkspace({
  profile,
  initialProjects,
  initialGithubConfigured,
  initialGithubMissing,
  initialGithubConnection,
  initialSelectedRepos,
  initialPortfolio,
  suggestedSlug,
  initialTab,
  githubBanner,
  migrationWarning,
}: {
  profile: StudentProfile;
  initialProjects: StudentProject[];
  initialGithubConfigured: boolean;
  initialGithubMissing: string[];
  initialGithubConnection: GitHubConnection | null;
  initialSelectedRepos: GitHubSelectedRepo[];
  initialPortfolio: PortfolioSettings | null;
  suggestedSlug: string;
  initialTab?: string;
  githubBanner?: { variant: "success" | "danger"; text: string } | null;
  migrationWarning: string | null;
}) {
  const startTab: ProjectsTab =
    initialTab === "github" || initialTab === "portfolio" ? initialTab : "projects";
  const [tab, setTab] = React.useState<ProjectsTab>(startTab);
  const [projects, setProjects] = React.useState<StudentProject[]>(initialProjects);
  const [notice, setNotice] = React.useState<{ variant: "success" | "danger"; text: string } | null>(
    githubBanner ?? null
  );

  // Project create/edit modal state
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<StudentProject | null>(null);
  const [saving, setSaving] = React.useState(false);

  const [pTitle, setPTitle] = React.useState("");
  const [pShort, setPShort] = React.useState("");
  const [pDesc, setPDesc] = React.useState("");
  const [pCat, setPCat] = React.useState("Web Application");
  const [pTech, setPTech] = React.useState("");
  const [pStatus, setPStatus] = React.useState<ProjectStatus>("in_progress");
  const [pStart, setPStart] = React.useState("");
  const [pEnd, setPEnd] = React.useState("");
  const [pContribution, setPContribution] = React.useState("");
  const [pOutcomes, setPOutcomes] = React.useState("");
  const [pRepo, setPRepo] = React.useState("");
  const [pLive, setPLive] = React.useState("");
  const [pShowPortfolio, setPShowPortfolio] = React.useState(true);
  const [pFeatured, setPFeatured] = React.useState(false);

  // GitHub state
  const [ghConnection, setGhConnection] = React.useState<GitHubConnection | null>(
    initialGithubConnection
  );
  const [liveRepos, setLiveRepos] = React.useState<LiveGitHubRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = React.useState(false);
  const [selectedRepos, setSelectedRepos] =
    React.useState<GitHubSelectedRepo[]>(initialSelectedRepos);
  const [analyzingRepoId, setAnalyzingRepoId] = React.useState<string | null>(null);

  // Portfolio state
  const [pfSlug, setPfSlug] = React.useState(initialPortfolio?.slug ?? suggestedSlug);
  const [pfPublic, setPfPublic] = React.useState(initialPortfolio?.is_public ?? false);
  const [pfHeadline, setPfHeadline] = React.useState(
    initialPortfolio?.headline ?? profile.course_name ?? ""
  );
  const [pfBio, setPfBio] = React.useState(
    initialPortfolio?.bio ?? profile.career_goals ?? ""
  );
  const [pfAchievements, setPfAchievements] = React.useState(
    (initialPortfolio?.achievements ?? []).join("\n")
  );
  const [pfTheme, setPfTheme] = React.useState<PortfolioTheme>(
    initialPortfolio?.theme ?? "editorial_ivory"
  );
  const [showEmail, setShowEmail] = React.useState(initialPortfolio?.show_email ?? false);
  const [showPhone, setShowPhone] = React.useState(initialPortfolio?.show_phone ?? false);
  const [showCollege, setShowCollege] = React.useState(initialPortfolio?.show_college ?? true);
  const [showCourse, setShowCourse] = React.useState(initialPortfolio?.show_course ?? true);
  const [showSkills, setShowSkills] = React.useState(initialPortfolio?.show_skills ?? true);
  const [showInterests, setShowInterests] = React.useState(
    initialPortfolio?.show_interests ?? true
  );
  const [showGoals, setShowGoals] = React.useState(
    initialPortfolio?.show_career_goals ?? true
  );
  const [showAchievements, setShowAchievements] = React.useState(
    initialPortfolio?.show_achievements ?? true
  );
  const [showProjects, setShowProjects] = React.useState(
    initialPortfolio?.show_projects ?? true
  );
  const [showEducation, setShowEducation] = React.useState(
    initialPortfolio?.show_education ?? true
  );
  const [showExperience, setShowExperience] = React.useState(
    initialPortfolio?.show_experience ?? true
  );
  const [showInternships, setShowInternships] = React.useState(
    initialPortfolio?.show_internships ?? true
  );
  const [showCertifications, setShowCertifications] = React.useState(
    initialPortfolio?.show_certifications ?? true
  );
  const [sectionOrder, setSectionOrder] = React.useState<string[]>(
    initialPortfolio?.section_order && initialPortfolio.section_order.length > 0
      ? initialPortfolio.section_order
      : ["about", "education", "skills", "experience", "internships", "projects", "certifications", "achievements"]
  );
  const [draggingIdx, setDraggingIdx] = React.useState<number | null>(null);
  const [dropTargetIdx, setDropTargetIdx] = React.useState<number | null>(null);
  const [syncingResume, setSyncingResume] = React.useState(false);
  const [ghLink, setGhLink] = React.useState(initialPortfolio?.social_links?.github ?? "");
  const [liLink, setLiLink] = React.useState(initialPortfolio?.social_links?.linkedin ?? "");
  const [webLink, setWebLink] = React.useState(initialPortfolio?.social_links?.website ?? "");
  const [savingPf, setSavingPf] = React.useState(false);

  // Project Review & Publication Workflow state
  const [reviewingId, setReviewingId] = React.useState<string | null>(null);
  const [reviewAiConsent, setReviewAiConsent] = React.useState(false);
  const [reviewModalProj, setReviewModalProj] = React.useState<StudentProject | null>(null);
  const [reviewResult, setReviewResult] = React.useState<{
    status: string;
    score: number;
    completed: string[];
    missing: string[];
    invalidLinks: string[];
    suggestions: string[];
    linkChecks?: { label: string; url: string; status: string }[];
    aiSuggestions?: string[];
    aiNote?: string | null;
  } | null>(null);
  const [publishing, setPublishing] = React.useState(false);
  const [confirmPortfolioPublish, setConfirmPortfolioPublish] = React.useState(false);

  function openNewProject() {
    setEditingId(null);
    setPTitle("");
    setPShort("");
    setPDesc("");
    setPCat("Web Application");
    setPTech("");
    setPStatus("in_progress");
    setPStart("");
    setPEnd("");
    setPContribution("");
    setPOutcomes("");
    setPRepo("");
    setPLive("");
    setPShowPortfolio(false); // Always DRAFT by default!
    setPFeatured(false);
    setModalOpen(true);
  }

  function openEditProject(proj: StudentProject) {
    setEditingId(proj.id);
    setPTitle(proj.title);
    setPShort(proj.short_summary ?? "");
    setPDesc(proj.description ?? "");
    setPCat(proj.category);
    setPTech((proj.tech_stack ?? []).join(", "));
    setPStatus(proj.status);
    setPStart(proj.start_date ?? "");
    setPEnd(proj.end_date ?? "");
    setPContribution(proj.contribution ?? "");
    setPOutcomes(proj.outcomes ?? "");
    setPRepo(proj.repo_url ?? "");
    setPLive(proj.live_url ?? "");
    setPShowPortfolio(proj.show_in_portfolio);
    setPFeatured(proj.is_featured);
    setModalOpen(true);
  }

  async function handleSaveProject(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const body = {
        title: pTitle,
        short_summary: pShort,
        description: pDesc,
        category: pCat,
        tech_stack: parseCommaList(pTech),
        status: pStatus,
        start_date: pStart || null,
        end_date: pEnd || null,
        contribution: pContribution,
        outcomes: pOutcomes,
        repo_url: pRepo || null,
        live_url: pLive || null,
        show_in_portfolio: editingId ? pShowPortfolio : false,
        is_featured: pFeatured,
      };
      const url = editingId ? `/api/projects/${editingId}` : "/api/projects";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as {
        project?: StudentProject;
        error?: string;
      };
      if (!res.ok || !json.project) {
        setNotice({ variant: "danger", text: json.error ?? "Failed to save project." });
        return;
      }
      if (editingId) {
        setProjects((prev) => prev.map((x) => (x.id === editingId ? json.project! : x)));
      } else {
        setProjects((prev) => [json.project!, ...prev]);
      }
      setModalOpen(false);
      setNotice({
        variant: "success",
        text: `Project "${json.project.title}" saved and verified in Supabase.`,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProject() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${deleteTarget.id}`, { method: "DELETE" });
      if (res.ok) {
        setProjects((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        setNotice({ variant: "success", text: `Deleted "${deleteTarget.title}".` });
        setDeleteTarget(null);
      } else {
        setNotice({ variant: "danger", text: "Failed to delete project." });
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleUploadAttachment(projectId: string, file: File) {
    setNotice(null);
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`/api/projects/${projectId}/attachments`, {
      method: "POST",
      body: form,
    });
    const json = (await res.json().catch(() => ({}))) as {
      attachment?: StudentProject["attachments"][number];
      error?: string;
    };
    if (!res.ok || !json.attachment) {
      setNotice({ variant: "danger", text: json.error ?? "Upload failed." });
      return;
    }
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, attachments: [...(p.attachments ?? []), json.attachment!] }
          : p
      )
    );
    setNotice({ variant: "success", text: `Uploaded "${file.name}" to private storage.` });
  }

  // GitHub handlers
  async function handleFetchRepos() {
    setLoadingRepos(true);
    setNotice(null);
    try {
      const res = await fetch("/api/github/repos");
      const json = (await res.json().catch(() => ({}))) as {
        repos?: LiveGitHubRepo[];
        error?: string;
      };
      if (!res.ok || !json.repos) {
        setNotice({ variant: "danger", text: json.error ?? "Could not fetch repositories." });
        return;
      }
      setLiveRepos(json.repos);
    } finally {
      setLoadingRepos(false);
    }
  }

  async function handleSelectRepo(fullName: string) {
    setNotice(null);
    const res = await fetch("/api/github/repos/select", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: fullName }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      repo?: GitHubSelectedRepo;
      error?: string;
    };
    if (!res.ok || !json.repo) {
      setNotice({ variant: "danger", text: json.error ?? "Could not select repository." });
      return;
    }
    setSelectedRepos((prev) => {
      const exists = prev.some((r) => r.repo_id === json.repo!.repo_id);
      return exists
        ? prev.map((r) => (r.repo_id === json.repo!.repo_id ? json.repo! : r))
        : [json.repo!, ...prev];
    });
    setNotice({ variant: "success", text: `Added "${json.repo.full_name}" to your selected repositories.` });
  }

  async function handleAnalyzeRepo(selectedId: string) {
    setAnalyzingRepoId(selectedId);
    setNotice(null);
    try {
      const res = await fetch("/api/github/repos/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selected_repo_id: selectedId }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        repo?: GitHubSelectedRepo;
        error?: string;
      };
      if (!res.ok || !json.repo) {
        setNotice({ variant: "danger", text: json.error ?? "Repository analysis failed." });
        return;
      }
      setSelectedRepos((prev) => prev.map((r) => (r.id === selectedId ? json.repo! : r)));
      setNotice({
        variant: "success",
        text: `Analyzed "${json.repo.full_name}" using real repository metadata and Gemini.`,
      });
    } finally {
      setAnalyzingRepoId(null);
    }
  }

  async function handleImportRepoAsProject(repo: GitHubSelectedRepo) {
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: repo.name,
        short_summary: repo.description ?? repo.ai_summary?.slice(0, 200) ?? "",
        description: repo.ai_summary ?? repo.description ?? "",
        category: "Open Source",
        tech_stack: repo.analysis_json?.technologies ?? (repo.language ? [repo.language] : []),
        status: "completed",
        repo_url: repo.html_url,
        live_url: repo.homepage,
        github_repo_full_name: repo.full_name,
        ai_summary: repo.ai_summary,
        show_in_portfolio: false, // GitHub imports always start as DRAFT!
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { project?: StudentProject; error?: string };
    if (res.ok && json.project) {
      setProjects((prev) => [json.project!, ...prev]);
      setNotice({
        variant: "success",
        text: `Imported "${repo.name}" as a Draft in My Projects. Review it before publishing to your portfolio.`,
      });
    } else {
      setNotice({ variant: "danger", text: json.error ?? "Could not import repository." });
    }
  }

  async function handleDisconnectGitHub() {
    const res = await fetch("/api/github/disconnect", { method: "POST" });
    if (res.ok) {
      setGhConnection(null);
      setLiveRepos([]);
      setNotice({ variant: "success", text: "GitHub disconnected and token deleted from server vault." });
    }
  }

  async function handleRunProjectReview(proj: StudentProject) {
    setReviewingId(proj.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/projects/${proj.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aiConsent: reviewAiConsent }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        review?: NonNullable<typeof reviewResult>;
        publicationStatus?: StudentProject["publication_status"];
        error?: string;
      };
      if (!res.ok || !json.review) {
        setNotice({ variant: "danger", text: json.error ?? "Could not review project." });
        return;
      }
      setReviewResult(json.review);
      setReviewModalProj(proj);
      if (json.publicationStatus) {
        setProjects((prev) =>
          prev.map((p) => (p.id === proj.id ? { ...p, publication_status: json.publicationStatus } : p))
        );
      }
    } finally {
      setReviewingId(null);
    }
  }

  async function handleProjectPublishAction(
    proj: StudentProject,
    action: "publish" | "unpublish" | "keep_draft"
  ) {
    setPublishing(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/projects/${proj.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, confirmed: action === "publish" }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        project?: StudentProject;
        error?: string;
      };
      if (!res.ok || !json.project) {
        setNotice({ variant: "danger", text: json.error ?? "Publication update failed." });
        return;
      }
      setProjects((prev) => prev.map((p) => (p.id === proj.id ? json.project! : p)));
      setReviewModalProj(null);
      setReviewResult(null);
      setNotice({
        variant: "success",
        text:
          action === "publish"
            ? `"${proj.title}" is now published and approved for your public portfolio.`
            : action === "unpublish"
            ? `"${proj.title}" has been unpublished and hidden from your public portfolio.`
            : `"${proj.title}" kept as a private draft.`,
      });
    } finally {
      setPublishing(false);
    }
  }

  async function persistPortfolioSettings() {
    setSavingPf(true);
    setNotice(null);
    try {
      const res = await fetch("/api/portfolio", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: pfSlug,
          is_public: pfPublic,
          headline: pfHeadline,
          bio: pfBio,
          achievements: pfAchievements
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
          theme: pfTheme,
          show_email: showEmail,
          show_phone: showPhone,
          show_college: showCollege,
          show_course: showCourse,
          show_skills: showSkills,
          show_interests: showInterests,
          show_career_goals: showGoals,
          show_achievements: showAchievements,
          show_projects: showProjects,
          show_education: showEducation,
          show_experience: showExperience,
          show_internships: showInternships,
          show_certifications: showCertifications,
          section_order: sectionOrder,
          social_links: {
            github: ghLink || null,
            linkedin: liLink || null,
            website: webLink || null,
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        portfolio?: PortfolioSettings;
        error?: string;
      };
      if (!res.ok || !json.portfolio) {
        setNotice({ variant: "danger", text: json.error ?? "Failed to save portfolio settings." });
        return;
      }
      setPfSlug(json.portfolio.slug);
      setConfirmPortfolioPublish(false);
      setNotice({
        variant: "success",
        text: json.portfolio.is_public
          ? `Portfolio published! Public link: /portfolio/${json.portfolio.slug}`
          : "Portfolio settings saved (currently private).",
      });
    } finally {
      setSavingPf(false);
    }
  }

  async function handleSavePortfolio(e: React.FormEvent) {
    e.preventDefault();
    // Require explicit portfolio-wide confirmation modal when making portfolio public!
    if (pfPublic && !initialPortfolio?.is_public) {
      setConfirmPortfolioPublish(true);
      return;
    }
    await persistPortfolioSettings();
  }

  async function handleRefreshFromResume() {
    setSyncingResume(true);
    setNotice(null);
    try {
      const res = await fetch("/api/portfolio/sync-from-resume", { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as {
        portfolio?: PortfolioSettings;
        syncedFromResumeTitle?: string;
        preservedManualEdits?: boolean;
        error?: string;
      };
      if (!res.ok || !json.portfolio) {
        setNotice({ variant: "danger", text: json.error ?? "Could not sync from resume." });
        return;
      }
      if (json.portfolio.headline && !pfHeadline.trim()) setPfHeadline(json.portfolio.headline);
      if (json.portfolio.bio && !pfBio.trim()) setPfBio(json.portfolio.bio);
      if (json.portfolio.achievements?.length && !pfAchievements.trim()) {
        setPfAchievements(json.portfolio.achievements.join("\n"));
      }
      if (json.portfolio.social_links?.github && !ghLink.trim()) {
        setGhLink(json.portfolio.social_links.github);
      }
      if (json.portfolio.social_links?.linkedin && !liLink.trim()) {
        setLiLink(json.portfolio.social_links.linkedin);
      }
      if (json.portfolio.social_links?.website && !webLink.trim()) {
        setWebLink(json.portfolio.social_links.website);
      }
      setPfSlug(json.portfolio.slug);
      setNotice({
        variant: "success",
        text: `Synced verified sections from "${json.syncedFromResumeTitle ?? "your primary resume"}"${json.preservedManualEdits ? " while preserving your manual edits" : ""}.`,
      });
    } finally {
      setSyncingResume(false);
    }
  }

  function moveSection(index: number, delta: -1 | 1) {
    const next = [...sectionOrder];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setSectionOrder(next);
  }

  const selectedRepoIds = new Set(selectedRepos.map((r) => r.repo_id));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
            Showcase &amp; Engineering
          </p>
          <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
            Projects &amp; Portfolio
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage real projects, connect GitHub OAuth securely, and publish a privacy-controlled portfolio.
          </p>
        </div>
        <Button size="sm" onClick={openNewProject}>
          <Plus className="h-4 w-4" />
          New project
        </Button>
      </header>

      {migrationWarning && (
        <Alert variant="warning" title="Database migration required">
          {migrationWarning}
        </Alert>
      )}
      {notice && <Alert variant={notice.variant}>{notice.text}</Alert>}

      <TabsBar
        active={tab}
        onChange={setTab}
        tabs={[
          { value: "projects", label: "My Projects", icon: <FolderKanban className="h-4 w-4" />, badge: projects.length },
          { value: "github", label: "GitHub Integration", icon: <Github className="h-4 w-4" />, badge: selectedRepos.length },
          { value: "portfolio", label: "Portfolio Builder", icon: <Globe className="h-4 w-4" /> },
        ]}
      />

      {/* PROJECTS TAB */}
      {tab === "projects" && (
        <div className="space-y-4">
          {projects.length === 0 ? (
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title="No projects recorded yet"
              description="Add your academic, hackathon, engineering, or open-source projects—or import them from your connected GitHub account."
              action={
                <Button size="sm" onClick={openNewProject}>
                  <Plus className="h-4 w-4" />
                  Create my first project
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {projects.map((proj) => (
                <Card key={proj.id} className="card-interactive flex flex-col">
                  <CardHeader>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="emerald" className="capitalize">
                          {proj.status.replaceAll("_", " ")}
                        </Badge>
                        <Badge
                          variant={
                            (proj.publication_status ?? (proj.show_in_portfolio ? "published" : "draft")) === "published"
                              ? "success"
                              : proj.publication_status === "ready_to_publish"
                              ? "gold"
                              : proj.publication_status === "needs_review"
                              ? "warning"
                              : "neutral"
                          }
                          className="capitalize"
                        >
                          {(proj.publication_status ?? (proj.show_in_portfolio ? "published" : "draft")).replaceAll("_", " ")}
                        </Badge>
                        <Badge variant="neutral">{proj.category}</Badge>
                        {proj.is_featured && <Badge variant="gold">Featured</Badge>}
                      </div>
                      <CardTitle className="pt-1">{proj.title}</CardTitle>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(proj.publication_status ?? (proj.show_in_portfolio ? "published" : "draft")) === "published" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={publishing}
                          onClick={() => void handleProjectPublishAction(proj, "unpublish")}
                        >
                          Unpublish
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={reviewingId === proj.id}
                          onClick={() => void handleRunProjectReview(proj)}
                        >
                          Review project
                        </Button>
                      )}
                      <Button variant="outline" size="sm" onClick={() => openEditProject(proj)}>
                        Edit
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(proj)}
                        aria-label={`Delete ${proj.title}`}
                        className="p-2 text-ink-subtle hover:text-danger cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm flex-1 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      {(proj.short_summary || proj.description) && (
                        <p className="text-ink-secondary leading-relaxed">
                          {proj.short_summary || proj.description}
                        </p>
                      )}
                      {proj.tech_stack.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {proj.tech_stack.map((t) => (
                            <span key={t} className="rounded-full bg-canvas-subtle border border-border-subtle px-2 py-0.5 text-[11px] text-ink-secondary">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                      {proj.outcomes && (
                        <p className="text-xs text-ink-muted">
                          <strong className="text-ink">Outcomes:</strong> {proj.outcomes}
                        </p>
                      )}
                      {/* Attachments */}
                      <div className="pt-2 border-t border-border-subtle space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-ink-muted inline-flex items-center gap-1">
                            <Paperclip className="h-3.5 w-3.5" />
                            Attachments ({proj.attachments?.length ?? 0})
                          </span>
                          <label className="text-xs font-medium text-emerald hover:underline cursor-pointer inline-flex items-center gap-1">
                            <Upload className="h-3 w-3" /> Attach file
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp,application/pdf,.txt,.md"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void handleUploadAttachment(proj.id, f);
                              }}
                            />
                          </label>
                        </div>
                        {(proj.attachments ?? []).length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {proj.attachments.map((att) => (
                              <a
                                key={att.path}
                                href={att.signed_url ?? "#"}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-border bg-canvas-subtle px-2.5 py-1 text-[11px] text-ink hover:border-emerald"
                              >
                                {att.name}
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3 pt-2 text-xs">
                      {proj.repo_url && (
                        <a href={proj.repo_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-emerald font-medium hover:underline">
                          <Github className="h-3.5 w-3.5" /> Repository
                        </a>
                      )}
                      {proj.live_url && (
                        <a href={proj.live_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-emerald font-medium hover:underline">
                          <ExternalLink className="h-3.5 w-3.5" /> Live demo
                        </a>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* GITHUB TAB */}
      {tab === "github" && (
        <div className="space-y-5">
          {!initialGithubConfigured && (
            <Alert variant="warning" title="GitHub OAuth configuration required">
              Real GitHub OAuth requires setting these server-only environment variables in{" "}
              <code>.env.local</code> (never exposed to the browser):{" "}
              <strong>{initialGithubMissing.join(", ")}</strong>. Tokens are encrypted with
              AES-256-GCM inside the server-only <code>github_oauth_tokens</code> table.
            </Alert>
          )}

          <Card>
            <CardHeader>
              <div>
                <CardTitle>GitHub Account Connection</CardTitle>
                <CardDescription>
                  Secure OAuth with minimal permissions (read-only profile &amp; public repositories by default).
                </CardDescription>
              </div>
              {ghConnection ? (
                <Badge variant="success">Connected</Badge>
              ) : (
                <Badge variant="neutral">Not connected</Badge>
              )}
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              {ghConnection ? (
                <>
                  <div className="flex items-center gap-3">
                    <AvatarFanOut
                      identities={[
                        {
                          label: profile.full_name,
                          initials: getInitials(profile.full_name),
                        },
                        {
                          label: `@${ghConnection.github_login} (GitHub)`,
                          initials: getInitials(ghConnection.github_login),
                          imageUrl: ghConnection.avatar_url,
                        },
                      ]}
                    />
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {ghConnection.github_name || ghConnection.github_login}
                      </p>
                      <p className="text-xs text-ink-muted">
                        @{ghConnection.github_login} · Scope: {ghConnection.scope || "read:user"}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" loading={loadingRepos} onClick={() => void handleFetchRepos()}>
                      <RefreshCw className="h-4 w-4" />
                      Load my repositories
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => void handleDisconnectGitHub()}>
                      Disconnect
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <a href="/api/github/connect">
                    <Button size="sm" disabled={!initialGithubConfigured}>
                      <Github className="h-4 w-4" />
                      Connect GitHub (public repos)
                    </Button>
                  </a>
                  <a href="/api/github/connect?private=1">
                    <Button variant="outline" size="sm" disabled={!initialGithubConfigured}>
                      <Lock className="h-3.5 w-3.5" />
                      Include private repos
                    </Button>
                  </a>
                </div>
              )}
            </CardContent>
          </Card>

          {liveRepos.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Your GitHub Repositories ({liveRepos.length})</CardTitle>
                <CardDescription>Select repositories to analyze and feature in your portfolio.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {liveRepos.map((repo) => {
                  const chosen = selectedRepoIds.has(repo.repo_id);
                  return (
                    <div key={repo.repo_id} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/40 px-4 py-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <a href={repo.html_url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-ink hover:text-emerald truncate">
                            {repo.full_name}
                          </a>
                          {repo.is_private && <Badge variant="warning">Private</Badge>}
                          {repo.language && <Badge variant="neutral">{repo.language}</Badge>}
                        </div>
                        {repo.description && (
                          <p className="text-xs text-ink-muted truncate max-w-xl">{repo.description}</p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant={chosen ? "secondary" : "primary"}
                        disabled={chosen}
                        onClick={() => void handleSelectRepo(repo.full_name)}
                      >
                        {chosen ? <><Check className="h-3.5 w-3.5" /> Selected</> : "Select"}
                      </Button>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          {selectedRepos.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Selected Repositories &amp; AI Analysis</CardTitle>
                <CardDescription>Grounded strictly in real repository metadata, languages, root tree, and README.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {selectedRepos.map((repo) => (
                  <div key={repo.id} className="rounded-[var(--radius-md)] border border-border p-4 space-y-3 bg-surface-elevated">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-ink flex items-center gap-2">
                          {repo.full_name}
                          {repo.is_private && <Badge variant="warning">Private</Badge>}
                        </p>
                        <p className="text-xs text-ink-muted flex items-center gap-3 mt-0.5">
                          {repo.language && <span>{repo.language}</span>}
                          <span className="inline-flex items-center gap-1"><Star className="h-3 w-3" /> {repo.stargazers_count}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          loading={analyzingRepoId === repo.id}
                          onClick={() => void handleAnalyzeRepo(repo.id)}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Analyze with Gemini
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleImportRepoAsProject(repo)}
                        >
                          Add to Projects
                        </Button>
                      </div>
                    </div>
                    {repo.ai_summary && (
                      <div className="rounded-[var(--radius-sm)] border border-emerald-border bg-emerald-soft/40 p-3 text-xs text-ink-secondary space-y-2">
                        <p className="font-medium text-ink">{repo.ai_summary}</p>
                        {repo.analysis_json?.technologies && (
                          <div className="flex flex-wrap gap-1">
                            {repo.analysis_json.technologies.map((t) => (
                              <Badge key={t} variant="emerald">{t}</Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* PORTFOLIO BUILDER TAB */}
      {tab === "portfolio" && (
        <form onSubmit={handleSavePortfolio} className="space-y-5 max-w-4xl">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Public Shareable Portfolio</CardTitle>
                <CardDescription>
                  Choose exactly what is visible publicly. Private details stay hidden unless explicitly toggled on.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={syncingResume}
                  onClick={() => void handleRefreshFromResume()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh from resume
                </Button>
                {pfPublic && pfSlug && (
                  <Link href={`/portfolio/${pfSlug}`} target="_blank">
                    <Button variant="outline" size="sm">
                      <ExternalLink className="h-3.5 w-3.5" />
                      Preview public page
                    </Button>
                  </Link>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Public URL slug"
                  value={pfSlug}
                  onChange={(e) => setPfSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                  hint={`URL: /portfolio/${pfSlug || "your-slug"}`}
                  required
                />
                <Select
                  label="Portfolio theme"
                  value={pfTheme}
                  onChange={(e) => setPfTheme(e.target.value as PortfolioTheme)}
                >
                  <option value="editorial_ivory">Editorial Ivory</option>
                  <option value="sage_minimal">Sage Minimal</option>
                  <option value="classic_academic">Classic Academic</option>
                </Select>
              </div>
              <Input
                label="Headline"
                value={pfHeadline}
                onChange={(e) => setPfHeadline(e.target.value)}
                placeholder="e.g. Computer Science Student & Full-Stack Builder"
              />
              <Textarea
                label="Bio"
                value={pfBio}
                onChange={(e) => setPfBio(e.target.value)}
                placeholder="Write a concise introduction for recruiters, faculty, or collaborators."
              />
              <Textarea
                label="Achievements (one per line)"
                value={pfAchievements}
                onChange={(e) => setPfAchievements(e.target.value)}
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input label="GitHub URL" value={ghLink} onChange={(e) => setGhLink(e.target.value)} placeholder="https://github.com/..." />
                <Input label="LinkedIn URL" value={liLink} onChange={(e) => setLiLink(e.target.value)} placeholder="https://linkedin.com/in/..." />
                <Input label="Website URL" value={webLink} onChange={(e) => setWebLink(e.target.value)} placeholder="https://..." />
              </div>

              <div className="border-t border-border-subtle pt-4 space-y-3">
                <label className="flex items-center gap-2.5 text-sm font-semibold text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pfPublic}
                    onChange={(e) => setPfPublic(e.target.checked)}
                    className="h-4 w-4 accent-emerald cursor-pointer"
                  />
                  Make my portfolio publicly accessible via shareable link
                </label>

                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle pt-1">
                  Privacy Visibility Controls
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs text-ink-secondary">
                  {[
                    ["Show email", showEmail, setShowEmail],
                    ["Show phone", showPhone, setShowPhone],
                    ["Show college", showCollege, setShowCollege],
                    ["Show course & year", showCourse, setShowCourse],
                    ["Show skills", showSkills, setShowSkills],
                    ["Show interests", showInterests, setShowInterests],
                    ["Show career goals", showGoals, setShowGoals],
                    ["Show education", showEducation, setShowEducation],
                    ["Show work experience", showExperience, setShowExperience],
                    ["Show internships", showInternships, setShowInternships],
                    ["Show certifications", showCertifications, setShowCertifications],
                    ["Show achievements", showAchievements, setShowAchievements],
                    ["Show selected projects", showProjects, setShowProjects],
                  ].map(([label, val, setter]) => (
                    <label key={label as string} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={val as boolean}
                        onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                        className="h-4 w-4 accent-emerald cursor-pointer"
                      />
                      <span>{label as string}</span>
                    </label>
                  ))}
                </div>

                <div className="pt-3 border-t border-border-subtle space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-subtle">
                    Section Order (save to apply)
                  </p>
                  <div className="space-y-1.5 max-w-md">
                    {sectionOrder.map((key, idx) => (
                      <div
                        key={key}
                        draggable
                        data-dragging={draggingIdx === idx ? "true" : "false"}
                        data-drop-target={dropTargetIdx === idx && draggingIdx !== idx ? "true" : "false"}
                        onDragStart={() => setDraggingIdx(idx)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dropTargetIdx !== idx) setDropTargetIdx(idx);
                        }}
                        onDragLeave={() => {
                          if (dropTargetIdx === idx) setDropTargetIdx(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (draggingIdx !== null && draggingIdx !== idx) {
                            setSectionOrder((prev) => {
                              const next = [...prev];
                              const [moved] = next.splice(draggingIdx, 1);
                              next.splice(idx, 0, moved!);
                              return next;
                            });
                          }
                          setDraggingIdx(null);
                          setDropTargetIdx(null);
                        }}
                        onDragEnd={() => {
                          setDraggingIdx(null);
                          setDropTargetIdx(null);
                        }}
                        className="drag-lift flex items-center justify-between rounded-[var(--radius-sm)] border border-border-subtle bg-canvas-subtle/50 px-3 py-1.5 text-xs cursor-grab active:cursor-grabbing"
                      >
                        <span className="capitalize font-medium text-ink">
                          <span aria-hidden="true" className="mr-2 text-ink-subtle">⋮⋮</span>
                          {key}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveSection(idx, -1)}
                            disabled={idx === 0}
                            className="px-2 py-0.5 rounded border border-border bg-surface text-ink-secondary disabled:opacity-40 cursor-pointer"
                          >
                            Up
                          </button>
                          <button
                            type="button"
                            onClick={() => moveSection(idx, 1)}
                            disabled={idx === sectionOrder.length - 1}
                            className="px-2 py-0.5 rounded border border-border bg-surface text-ink-secondary disabled:opacity-40 cursor-pointer"
                          >
                            Down
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-border-subtle">
                <Button type="submit" loading={savingPf}>
                  Save portfolio settings
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Edit project" : "Create project"}
        className="max-w-2xl"
      >
        <form onSubmit={handleSaveProject} className="space-y-3">
          <Input label="Project title" value={pTitle} onChange={(e) => setPTitle(e.target.value)} required />
          <Input label="Short summary" value={pShort} onChange={(e) => setPShort(e.target.value)} placeholder="One concise line summarizing the project" />
          <Textarea label="Detailed description" value={pDesc} onChange={(e) => setPDesc(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Category" value={pCat} onChange={(e) => setPCat(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <Select label="Status" value={pStatus} onChange={(e) => setPStatus(e.target.value as ProjectStatus)}>
              <option value="planned">Planned</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </Select>
            <Input label="Start date" type="date" value={pStart} onChange={(e) => setPStart(e.target.value)} />
            <Input label="Completion date" type="date" value={pEnd} onChange={(e) => setPEnd(e.target.value)} />
          </div>
          <Input label="Technology stack (comma-separated)" value={pTech} onChange={(e) => setPTech(e.target.value)} placeholder="Next.js, TypeScript, Supabase" />
          <Textarea label="My individual contribution" className="min-h-[72px]" value={pContribution} onChange={(e) => setPContribution(e.target.value)} />
          <Textarea label="Outcomes & achievements" className="min-h-[72px]" value={pOutcomes} onChange={(e) => setPOutcomes(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Repository URL" type="url" value={pRepo} onChange={(e) => setPRepo(e.target.value)} placeholder="https://github.com/..." />
            <Input label="Live URL" type="url" value={pLive} onChange={(e) => setPLive(e.target.value)} placeholder="https://..." />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1 text-xs text-ink-secondary">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} className="h-4 w-4 accent-emerald" />
              Mark as featured
            </label>
            <span className="text-[11.5px] text-ink-muted">
              {editingId
                ? `Current visibility: ${(projects.find((x) => x.id === editingId)?.publication_status ?? "draft").replaceAll("_", " ")}. Use "Review project" to publish.`
                : "New projects save as Draft (private) until reviewed and published."}
            </span>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-border-subtle">
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={saving}>
              {editingId ? "Save changes" : "Create project"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete project?"
        description={`This will permanently delete "${deleteTarget?.title ?? ""}" and its private storage attachments.`}
        confirmLabel="Delete project"
        loading={saving}
        onConfirm={handleDeleteProject}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Project Readiness Review & Explicit Publication Decision Modal */}
      <Modal
        open={Boolean(reviewModalProj && reviewResult)}
        onClose={() => {
          setReviewModalProj(null);
          setReviewResult(null);
        }}
        title="Your project has been reviewed."
        className="max-w-xl"
      >
        {reviewModalProj && reviewResult && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-ink">{reviewModalProj.title}</p>
              <Badge variant={reviewResult.status === "ready_to_publish" ? "success" : "warning"}>
                Readiness: {reviewResult.score}%
              </Badge>
            </div>

            {reviewResult.completed.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-success mb-1">Completed</p>
                <ul className="list-disc pl-4 text-xs text-ink-secondary space-y-0.5">
                  {reviewResult.completed.map((c, i) => <li key={i}>{c}</li>)}
                </ul>
              </div>
            )}

            {reviewResult.missing.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-warning mb-1">Missing Information</p>
                <ul className="list-disc pl-4 text-xs text-ink-secondary space-y-0.5">
                  {reviewResult.missing.map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              </div>
            )}

            {reviewResult.invalidLinks.length > 0 && (
              <Alert variant="danger" title="Fix invalid links before publishing">
                {reviewResult.invalidLinks.join(" · ")}
              </Alert>
            )}

            {(reviewResult.suggestions.length > 0 || (reviewResult.aiSuggestions?.length ?? 0) > 0) && (
              <div className="rounded-[var(--radius-md)] bg-canvas-subtle/50 border border-border-subtle p-3 space-y-1.5 text-xs">
                <p className="font-semibold text-ink">Suggested Improvements</p>
                <ul className="list-disc pl-4 text-ink-secondary space-y-0.5">
                  {reviewResult.suggestions.map((s, i) => <li key={i}>{s}</li>)}
                  {(reviewResult.aiSuggestions ?? []).map((s, i) => (
                    <li key={`ai-${i}`}><span className="font-medium text-emerald">[AI suggestion]</span> {s}</li>
                  ))}
                </ul>
                {reviewResult.aiNote && <p className="text-[11px] text-ink-muted">{reviewResult.aiNote}</p>}
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
              <input
                type="checkbox"
                checked={reviewAiConsent}
                onChange={(e) => setReviewAiConsent(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald"
              />
              Allow optional AI phrasing critique on next review (never invents details).
            </label>

            <div className="border-t border-border-subtle pt-3 space-y-3">
              <p className="font-medium text-ink text-sm">
                Would you like to include this project in your public portfolio?
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const proj = reviewModalProj;
                    setReviewModalProj(null);
                    setReviewResult(null);
                    openEditProject(proj);
                  }}
                >
                  Edit project
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={publishing}
                  onClick={() => void handleProjectPublishAction(reviewModalProj, "keep_draft")}
                >
                  Keep as draft
                </Button>
                <Button
                  size="sm"
                  loading={publishing}
                  disabled={reviewResult.invalidLinks.length > 0}
                  onClick={() => void handleProjectPublishAction(reviewModalProj, "publish")}
                >
                  Publish project
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Portfolio-Wide Publication Confirmation Modal */}
      <Modal
        open={confirmPortfolioPublish}
        onClose={() => setConfirmPortfolioPublish(false)}
        title="Confirm Public Portfolio Visibility"
        className="max-w-lg"
      >
        <div className="space-y-4 text-sm">
          <Alert variant="warning" title="Review what visitors will see">
            Making your portfolio public exposes ONLY the explicitly approved items below at{" "}
            <code className="font-mono-code">/portfolio/{pfSlug}</code>.
          </Alert>
          <div className="space-y-1.5 text-xs">
            <p className="font-semibold text-ink">
              Published projects ({projects.filter((p) => (p.publication_status ?? (p.show_in_portfolio ? "published" : "draft")) === "published").length})
            </p>
            {projects.filter((p) => (p.publication_status ?? (p.show_in_portfolio ? "published" : "draft")) === "published").length === 0 ? (
              <p className="text-ink-muted">No projects are published yet. Draft projects stay private.</p>
            ) : (
              <ul className="list-disc pl-4 text-ink-secondary">
                {projects
                  .filter((p) => (p.publication_status ?? (p.show_in_portfolio ? "published" : "draft")) === "published")
                  .map((p) => <li key={p.id}>{p.title}</li>)}
              </ul>
            )}
          </div>
          <div className="space-y-1.5 text-xs">
            <p className="font-semibold text-ink">Visible personal fields</p>
            <div className="flex flex-wrap gap-1.5">
              {showEmail && <Badge variant="danger">Email (personal)</Badge>}
              {showPhone && <Badge variant="danger">Phone (personal)</Badge>}
              {showCollege && <Badge variant="neutral">College</Badge>}
              {showCourse && <Badge variant="neutral">Course</Badge>}
              {showSkills && <Badge variant="neutral">Skills</Badge>}
              {showEducation && <Badge variant="neutral">Education</Badge>}
              {showExperience && <Badge variant="neutral">Experience</Badge>}
              {showInternships && <Badge variant="neutral">Internships</Badge>}
              {showCertifications && <Badge variant="neutral">Certifications</Badge>}
              {showAchievements && <Badge variant="neutral">Achievements</Badge>}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-border-subtle">
            <Button variant="outline" size="sm" onClick={() => setConfirmPortfolioPublish(false)}>
              Cancel
            </Button>
            <Button size="sm" loading={savingPf} onClick={() => void persistPortfolioSettings()}>
              Confirm &amp; publish portfolio
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
