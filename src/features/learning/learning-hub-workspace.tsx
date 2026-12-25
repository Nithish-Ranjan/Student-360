"use client";

import * as React from "react";
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  Compass,
  ExternalLink,
  History,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import type {
  LearningGoal,
  LearningPath,
  LearningProgressEntry,
  LearningProgressStatus,
  LearningResource,
} from "@/types/phase2";
import { TabsBar } from "@/components/ui/tabs";
import { Modal } from "@/components/ui/modal";
import { ProgressBar } from "@/components/ui/progress";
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
import { formatShortDate, parseCommaList } from "@/utils/cn";

type LearningTab = "overview" | "plan" | "resources" | "history";

interface RecommendationItem {
  resource_id?: string | null;
  title: string;
  provider: string;
  external_url: string;
  difficulty: string;
  reason: string;
  next_step: string;
  verified: boolean;
}

export function LearningHubWorkspace({
  initialResources,
  initialPaths,
  initialProgress,
  initialGoals,
  migrationWarning,
}: {
  initialResources: LearningResource[];
  initialPaths: LearningPath[];
  initialProgress: LearningProgressEntry[];
  initialGoals: LearningGoal[];
  migrationWarning: string | null;
}) {
  const [tab, setTab] = React.useState<LearningTab>("overview");
  const [resources, setResources] = React.useState<LearningResource[]>(initialResources);
  const [paths, setPaths] = React.useState<LearningPath[]>(initialPaths);
  const [progress, setProgress] = React.useState<LearningProgressEntry[]>(initialProgress);
  const [goals, setGoals] = React.useState<LearningGoal[]>(initialGoals);

  const [notice, setNotice] = React.useState<{ variant: "success" | "danger"; text: string } | null>(null);

  // Filters
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [difficultyFilter, setDifficultyFilter] = React.useState("all");

  // AI Recommendations
  const [recLoading, setRecLoading] = React.useState(false);
  const [recSummary, setRecSummary] = React.useState<string | null>(null);
  const [recs, setRecs] = React.useState<RecommendationItem[]>([]);

  // Modals
  const [pathModal, setPathModal] = React.useState(false);
  const [pathTitle, setPathTitle] = React.useState("");
  const [pathRole, setPathRole] = React.useState("");
  const [pathDesc, setPathDesc] = React.useState("");

  const [goalModal, setGoalModal] = React.useState(false);
  const [goalTitle, setGoalTitle] = React.useState("");
  const [goalSkill, setGoalSkill] = React.useState("");
  const [goalDate, setGoalDate] = React.useState("");

  const [resModal, setResModal] = React.useState(false);
  const [resTitle, setResTitle] = React.useState("");
  const [resProvider, setResProvider] = React.useState("");
  const [resUrl, setResUrl] = React.useState("");
  const [resCategory, setResCategory] = React.useState("Web Development");
  const [resSkills, setResSkills] = React.useState("");
  const [resDiff, setResDiff] = React.useState<"beginner" | "intermediate" | "advanced">("beginner");

  const [busy, setBusy] = React.useState(false);

  // Real derived stats (zero fabricated data!)
  const plannedCount = progress.filter((p) => p.status === "planned").length;
  const inProgressCount = progress.filter((p) => p.status === "in_progress").length;
  const completedItems = progress.filter((p) => p.status === "completed");
  const overallPercent =
    progress.length > 0
      ? Math.round(progress.reduce((sum, p) => sum + p.progress_percent, 0) / progress.length)
      : 0;

  const categories = React.useMemo(
    () => Array.from(new Set(resources.map((r) => r.category))).sort(),
    [resources]
  );

  const filteredResources = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return resources.filter((r) => {
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (difficultyFilter !== "all" && r.difficulty !== difficultyFilter) return false;
      if (!q) return true;
      return `${r.title} ${r.provider} ${r.description ?? ""} ${r.skill_tags.join(" ")}`
        .toLowerCase()
        .includes(q);
    });
  }, [resources, search, categoryFilter, difficultyFilter]);

  const savedResourceIds = React.useMemo(
    () => new Set(progress.map((p) => p.resource_id).filter(Boolean)),
    [progress]
  );

  async function addResourceToPlan(resource: LearningResource, bookmark = false) {
    setNotice(null);
    const res = await fetch("/api/learning/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resource_id: resource.id,
        title: resource.title,
        topic: resource.category,
        provider: resource.provider,
        external_url: resource.external_url,
        is_bookmarked: bookmark,
        status: "planned",
        progress_percent: 0,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      item?: LearningProgressEntry;
      deduplicated?: boolean;
      error?: string;
    };
    if (!res.ok || !json.item) {
      setNotice({ variant: "danger", text: json.error ?? "Failed to add resource." });
      return;
    }
    if (json.deduplicated) {
      setNotice({ variant: "success", text: `"${resource.title}" is already in your learning plan.` });
      return;
    }
    setProgress((prev) => [json.item!, ...prev]);
    setNotice({ variant: "success", text: `Added "${resource.title}" to your learning plan.` });
  }

  async function updateProgressItem(
    id: string,
    patch: Partial<{ status: LearningProgressStatus; progress_percent: number; is_bookmarked: boolean }>
  ) {
    const res = await fetch(`/api/learning/progress/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const json = (await res.json().catch(() => ({}))) as { item?: LearningProgressEntry; error?: string };
    if (res.ok && json.item) {
      setProgress((prev) => prev.map((p) => (p.id === id ? json.item! : p)));
    } else {
      setNotice({ variant: "danger", text: json.error ?? "Could not update progress." });
    }
  }

  async function deleteProgressItem(id: string) {
    const res = await fetch(`/api/learning/progress/${id}`, { method: "DELETE" });
    if (res.ok) {
      setProgress((prev) => prev.filter((p) => p.id !== id));
    }
  }

  async function handleCreatePath(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/learning/paths", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: pathTitle, target_role: pathRole, description: pathDesc }),
      });
      const json = (await res.json().catch(() => ({}))) as { path?: LearningPath; error?: string };
      if (!res.ok || !json.path) {
        setNotice({ variant: "danger", text: json.error ?? "Failed to create path." });
        return;
      }
      setPaths((prev) => [json.path!, ...prev]);
      setPathTitle("");
      setPathRole("");
      setPathDesc("");
      setPathModal(false);
      setNotice({ variant: "success", text: `Created learning path "${json.path.title}".` });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePath(id: string) {
    const res = await fetch(`/api/learning/paths/${id}`, { method: "DELETE" });
    if (res.ok) setPaths((prev) => prev.filter((p) => p.id !== id));
  }

  async function handleCreateGoal(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/learning/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: goalTitle, target_skill: goalSkill, target_date: goalDate }),
      });
      const json = (await res.json().catch(() => ({}))) as { goal?: LearningGoal; error?: string };
      if (!res.ok || !json.goal) {
        setNotice({ variant: "danger", text: json.error ?? "Failed to save goal." });
        return;
      }
      setGoals((prev) => [json.goal!, ...prev]);
      setGoalTitle("");
      setGoalSkill("");
      setGoalDate("");
      setGoalModal(false);
    } finally {
      setBusy(false);
    }
  }

  async function toggleGoal(goal: LearningGoal) {
    const nextStatus = goal.status === "completed" ? "active" : "completed";
    const res = await fetch(`/api/learning/goals/${goal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const json = (await res.json().catch(() => ({}))) as { goal?: LearningGoal };
    if (res.ok && json.goal) {
      setGoals((prev) => prev.map((g) => (g.id === goal.id ? json.goal! : g)));
    }
  }

  async function deleteGoal(id: string) {
    const res = await fetch(`/api/learning/goals/${id}`, { method: "DELETE" });
    if (res.ok) setGoals((prev) => prev.filter((g) => g.id !== id));
  }

  async function handleAddCustomResource(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/learning/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: resTitle,
          provider: resProvider,
          external_url: resUrl,
          category: resCategory,
          skill_tags: parseCommaList(resSkills),
          difficulty: resDiff,
          resource_type: "tutorial",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        resource?: LearningResource;
        error?: string;
      };
      if (!res.ok || !json.resource) {
        setNotice({ variant: "danger", text: json.error ?? "Failed to save bookmark." });
        return;
      }
      setResources((prev) => [json.resource!, ...prev]);
      setResTitle("");
      setResProvider("");
      setResUrl("");
      setResSkills("");
      setResModal(false);
      setNotice({ variant: "success", text: `Saved external bookmark "${json.resource.title}".` });
    } finally {
      setBusy(false);
    }
  }

  async function handleRecommendNext() {
    setRecLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/learning/recommend", { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as {
        summary?: string;
        recommendations?: RecommendationItem[];
        error?: string;
      };
      if (!res.ok || !json.recommendations) {
        setNotice({ variant: "danger", text: json.error ?? "Could not fetch recommendations." });
        return;
      }
      setRecSummary(json.summary ?? null);
      setRecs(json.recommendations);
    } catch {
      setNotice({ variant: "danger", text: "Network error while generating recommendations." });
    } finally {
      setRecLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
            Phase 2 · Continuous Growth
          </p>
          <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
            Learning Hub
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Organize career roadmaps, track real progress, and explore verified external resources.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setGoalModal(true)}>
            <Target className="h-4 w-4" />
            New goal
          </Button>
          <Button size="sm" onClick={() => setPathModal(true)}>
            <Plus className="h-4 w-4" />
            New roadmap
          </Button>
        </div>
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
          { value: "overview", label: "Overview", icon: <Compass className="h-4 w-4" /> },
          { value: "plan", label: "My Plan & Goals", icon: <Target className="h-4 w-4" />, badge: progress.length },
          { value: "resources", label: "Resource Library", icon: <BookOpen className="h-4 w-4" />, badge: resources.length },
          { value: "history", label: "History", icon: <History className="h-4 w-4" />, badge: completedItems.length },
        ]}
      />

      {/* OVERVIEW */}
      {tab === "overview" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card><CardContent className="p-5"><p className="text-xs uppercase tracking-[0.1em] text-ink-subtle font-semibold">Overall Progress</p><p className="mt-2 font-display text-3xl text-ink">{overallPercent}%</p><ProgressBar value={overallPercent} className="mt-3" height="xs" /></CardContent></Card>
            <Card><CardContent className="p-5"><p className="text-xs uppercase tracking-[0.1em] text-ink-subtle font-semibold">Planned</p><p className="mt-2 font-display text-3xl text-ink">{plannedCount}</p><p className="mt-1 text-xs text-ink-muted">Topics queued</p></CardContent></Card>
            <Card><CardContent className="p-5"><p className="text-xs uppercase tracking-[0.1em] text-ink-subtle font-semibold">In Progress</p><p className="mt-2 font-display text-3xl text-emerald">{inProgressCount}</p><p className="mt-1 text-xs text-ink-muted">Active study items</p></CardContent></Card>
            <Card><CardContent className="p-5"><p className="text-xs uppercase tracking-[0.1em] text-ink-subtle font-semibold">Completed</p><p className="mt-2 font-display text-3xl text-success">{completedItems.length}</p><p className="mt-1 text-xs text-ink-muted">Verified completions</p></CardContent></Card>
          </div>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recommended Next Steps</CardTitle>
                <CardDescription>
                  Personalized using your verified profile, recent skill gaps, and actual learning plan. Every link points to the verified external catalog.
                </CardDescription>
              </div>
              <Button size="sm" loading={recLoading} onClick={() => void handleRecommendNext()}>
                <Sparkles className="h-4 w-4" />
                Get recommendations
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {recSummary && <p className="text-sm text-ink-secondary">{recSummary}</p>}
              {recs.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {recs.map((rec, i) => (
                    <div key={i} className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/40 p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-ink">{rec.title}</p>
                          <p className="text-xs text-ink-muted">{rec.provider} · {rec.difficulty}</p>
                        </div>
                        <Badge variant="emerald">External</Badge>
                      </div>
                      <p className="text-xs text-ink-secondary">{rec.reason}</p>
                      <p className="text-xs text-emerald font-medium">Next step: {rec.next_step}</p>
                      <a
                        href={rec.external_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald hover:underline"
                      >
                        Visit verified resource <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-ink-muted">
                  Click &ldquo;Get recommendations&rdquo; to generate personalized next steps from our verified resource catalog.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Career Roadmaps</CardTitle>
                <CardDescription>Group your learning plan items toward target roles.</CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={() => setPathModal(true)}>
                <Plus className="h-3.5 w-3.5" /> Add roadmap
              </Button>
            </CardHeader>
            <CardContent>
              {paths.length === 0 ? (
                <p className="text-sm text-ink-muted">No roadmaps created yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {paths.map((p) => (
                    <div key={p.id} className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/40 p-4 flex justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-ink">{p.title}</p>
                        {p.target_role && <Badge variant="gold">{p.target_role}</Badge>}
                        {p.description && <p className="text-xs text-ink-muted">{p.description}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeletePath(p.id)}
                        className="text-ink-subtle hover:text-danger cursor-pointer self-start"
                        aria-label={`Delete ${p.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* MY PLAN & GOALS */}
      {tab === "plan" && (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Learning Goals</CardTitle>
                <CardDescription>Track concrete skill targets and deadlines.</CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={() => setGoalModal(true)}>
                <Plus className="h-3.5 w-3.5" /> Add goal
              </Button>
            </CardHeader>
            <CardContent>
              {goals.length === 0 ? (
                <p className="text-sm text-ink-muted">No learning goals yet.</p>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {goals.map((g) => (
                    <li key={g.id} className="py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => void toggleGoal(g)}
                        className="flex items-start gap-3 text-left cursor-pointer min-w-0"
                      >
                        <CheckCircle2
                          className={`h-5 w-5 shrink-0 mt-0.5 ${
                            g.status === "completed" ? "text-success" : "text-border-strong"
                          }`}
                        />
                        <div className="min-w-0">
                          <p className={`text-sm font-medium ${g.status === "completed" ? "line-through text-ink-muted" : "text-ink"}`}>
                            {g.title}
                          </p>
                          <p className="text-xs text-ink-muted">
                            {g.target_skill ? `Skill: ${g.target_skill}` : ""}
                            {g.target_skill && g.target_date ? " · " : ""}
                            {g.target_date ? `Target: ${g.target_date}` : ""}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteGoal(g.id)}
                        className="text-ink-subtle hover:text-danger cursor-pointer"
                        aria-label={`Delete ${g.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Active Learning Plan</CardTitle>
                <CardDescription>Adjust status and completion percentage — every change persists to Supabase.</CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={() => setTab("resources")}>
                Browse resources
              </Button>
            </CardHeader>
            <CardContent>
              {progress.length === 0 ? (
                <EmptyState
                  icon={<BookOpen className="h-5 w-5" />}
                  title="Your learning plan is empty"
                  description="Browse the Resource Library to add verified external courses, docs, or roadmaps to your plan."
                  action={<Button size="sm" onClick={() => setTab("resources")}>Explore library</Button>}
                />
              ) : (
                <div className="space-y-3">
                  {progress.map((item) => (
                    <div key={item.id} className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/40 p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-ink">{item.title}</p>
                            {item.external_url && <Badge variant="neutral">External</Badge>}
                            {item.is_bookmarked && <Badge variant="gold">Bookmarked</Badge>}
                          </div>
                          <p className="text-xs text-ink-muted">
                            {[item.provider, item.topic].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={item.status}
                            onChange={(e) =>
                              void updateProgressItem(item.id, {
                                status: e.target.value as LearningProgressStatus,
                              })
                            }
                            aria-label={`Status for ${item.title}`}
                            className="h-8 rounded-[var(--radius-sm)] border border-border bg-surface-elevated px-2.5 text-xs text-ink"
                          >
                            <option value="planned">Planned</option>
                            <option value="in_progress">In Progress</option>
                            <option value="completed">Completed</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              void updateProgressItem(item.id, { is_bookmarked: !item.is_bookmarked })
                            }
                            className={`p-1.5 rounded cursor-pointer ${
                              item.is_bookmarked ? "text-gold-hover" : "text-ink-subtle hover:text-ink"
                            }`}
                            aria-label="Toggle bookmark"
                          >
                            <Bookmark className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteProgressItem(item.id)}
                            className="p-1.5 text-ink-subtle hover:text-danger cursor-pointer"
                            aria-label={`Remove ${item.title}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={item.progress_percent}
                          onChange={(e) => {
                            const pct = Number(e.target.value);
                            setProgress((prev) =>
                              prev.map((x) => (x.id === item.id ? { ...x, progress_percent: pct } : x))
                            );
                          }}
                          onMouseUp={(e) => {
                            const pct = Number((e.target as HTMLInputElement).value);
                            void updateProgressItem(item.id, {
                              progress_percent: pct,
                              status: pct === 100 ? "completed" : pct > 0 ? "in_progress" : "planned",
                            });
                          }}
                          onTouchEnd={(e) => {
                            const pct = Number((e.target as HTMLInputElement).value);
                            void updateProgressItem(item.id, {
                              progress_percent: pct,
                              status: pct === 100 ? "completed" : pct > 0 ? "in_progress" : "planned",
                            });
                          }}
                          className="flex-1 accent-emerald cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-ink w-9 text-right">
                          {item.progress_percent}%
                        </span>
                      </div>
                      {item.external_url && (
                        <a
                          href={item.external_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-emerald hover:underline"
                        >
                          Open external resource <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* RESOURCE LIBRARY */}
      {tab === "resources" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3 flex-1 min-w-[260px]">
                <div className="w-full sm:w-64">
                  <Input
                    label="Search resources"
                    placeholder="React, Python, SQL..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div className="w-full sm:w-52">
                  <Select
                    label="Category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="all">All categories</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </Select>
                </div>
                <div className="w-full sm:w-40">
                  <Select
                    label="Level"
                    value={difficultyFilter}
                    onChange={(e) => setDifficultyFilter(e.target.value)}
                  >
                    <option value="all">All levels</option>
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </Select>
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => setResModal(true)}>
                <Plus className="h-4 w-4" />
                Add external link
              </Button>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredResources.map((r) => {
              const inPlan = savedResourceIds.has(r.id);
              return (
                <Card key={r.id} className="card-interactive flex flex-col">
                  <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={r.is_verified ? "emerald" : "neutral"}>
                          {r.is_verified ? "Verified External" : "My Bookmark"}
                        </Badge>
                        <Badge variant="neutral" className="capitalize">{r.difficulty}</Badge>
                        <Badge variant="gold" className="capitalize">{r.resource_type}</Badge>
                      </div>
                      <h3 className="font-display text-lg font-medium text-ink leading-snug">
                        {r.title}
                      </h3>
                      <p className="text-xs font-medium text-ink-muted">
                        {r.provider} · {r.category}
                        {r.estimated_hours ? ` · ~${r.estimated_hours} hrs` : ""}
                      </p>
                      {r.description && (
                        <p className="text-sm text-ink-secondary leading-relaxed">{r.description}</p>
                      )}
                      {r.skill_tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {r.skill_tags.slice(0, 5).map((tag) => (
                            <span key={tag} className="rounded-full bg-canvas-subtle px-2 py-0.5 text-[11px] text-ink-muted">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border-subtle">
                      <a
                        href={r.external_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald hover:underline"
                      >
                        Open external link <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <Button
                        size="sm"
                        variant={inPlan ? "secondary" : "primary"}
                        disabled={inPlan}
                        onClick={() => void addResourceToPlan(r)}
                      >
                        {inPlan ? "In your plan" : "Add to plan"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* HISTORY */}
      {tab === "history" && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Completed Learning Records</CardTitle>
              <CardDescription>Only items you explicitly marked as completed appear here.</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {completedItems.length === 0 ? (
              <EmptyState
                icon={<History className="h-5 w-5" />}
                title="No completed items yet"
                description="Mark any topic or resource in your learning plan as completed to build your verified learning history."
              />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {completedItems.map((item) => (
                  <li key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-ink">{item.title}</p>
                      <p className="text-xs text-ink-muted">
                        {[item.provider, item.topic].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <Badge variant="success">
                      Completed {formatShortDate(item.completed_at ?? item.updated_at)}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modals */}
      <Modal open={pathModal} onClose={() => setPathModal(false)} title="Create learning roadmap">
        <form onSubmit={handleCreatePath} className="space-y-4">
          <Input label="Roadmap title" value={pathTitle} onChange={(e) => setPathTitle(e.target.value)} required placeholder="e.g. Full-Stack Web Developer Path" />
          <Input label="Target role (optional)" value={pathRole} onChange={(e) => setPathRole(e.target.value)} placeholder="e.g. Software Engineer" />
          <Textarea label="Description (optional)" value={pathDesc} onChange={(e) => setPathDesc(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setPathModal(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Create roadmap</Button>
          </div>
        </form>
      </Modal>

      <Modal open={goalModal} onClose={() => setGoalModal(false)} title="Add learning goal">
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <Input label="Goal" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} required placeholder="e.g. Complete PostgreSQL tutorial & build a schema" />
          <Input label="Target skill (optional)" value={goalSkill} onChange={(e) => setGoalSkill(e.target.value)} placeholder="e.g. PostgreSQL" />
          <Input label="Target date (optional)" type="date" value={goalDate} onChange={(e) => setGoalDate(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setGoalModal(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save goal</Button>
          </div>
        </form>
      </Modal>

      <Modal open={resModal} onClose={() => setResModal(false)} title="Add external resource bookmark">
        <form onSubmit={handleAddCustomResource} className="space-y-3">
          <Input label="Title" value={resTitle} onChange={(e) => setResTitle(e.target.value)} required />
          <Input label="Provider / Site" value={resProvider} onChange={(e) => setResProvider(e.target.value)} required placeholder="e.g. MIT OCW, freeCodeCamp" />
          <Input label="External URL" type="url" value={resUrl} onChange={(e) => setResUrl(e.target.value)} required placeholder="https://..." />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Category" value={resCategory} onChange={(e) => setResCategory(e.target.value)} />
            <Select label="Difficulty" value={resDiff} onChange={(e) => setResDiff(e.target.value as "beginner" | "intermediate" | "advanced")}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </Select>
          </div>
          <Input label="Skill tags (comma-separated)" value={resSkills} onChange={(e) => setResSkills(e.target.value)} placeholder="Python, Flask, REST" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setResModal(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save bookmark</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
