"use client";

import * as React from "react";
import {
  Briefcase,
  CheckCircle2,
  ExternalLink,
  FileText,
  Plus,
  Printer,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from "lucide-react";
import type { StudentProfile } from "@/types/database";
import type {
  JobMatchRecord,
  ResumeAnalysisRecord,
  ResumeContent,
  ResumeTemplate,
  SkillGapAnalysisRecord,
  StudentResume,
} from "@/types/phase2";
import { TabsBar } from "@/components/ui/tabs";
import { ConfirmDialog } from "@/components/ui/modal";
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
import { ResumePreview } from "@/features/career/resume-preview";
import { ResumeOnboardingPanel } from "@/features/career/resume-onboarding-panel";
import { buildInitialResumeContent } from "@/features/career/resume-helpers";
import { formatShortDate, parseCommaList } from "@/utils/cn";

type CareerTab = "builder" | "analyzer" | "matcher" | "gaps";

const TEMPLATES: { value: ResumeTemplate; label: string; desc: string }[] = [
  {
    value: "classic_editorial",
    label: "Classic Editorial",
    desc: "Centered serif header with emerald accents",
  },
  {
    value: "modern_minimal",
    label: "Modern Minimal",
    desc: "Clean left-aligned sans layout",
  },
  {
    value: "compact_technical",
    label: "Compact Technical",
    desc: "Dense single-page engineering format",
  },
];

function newId(prefix: string): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? `${prefix}-${crypto.randomUUID().slice(0, 8)}`
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function linesToArray(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

export function ResumeCareerWorkspace({
  profile,
  initialResumes,
  initialAnalyses,
  initialMatches,
  initialGaps,
  initialTab,
  initialAction,
  migrationWarning,
}: {
  profile: StudentProfile;
  initialResumes: StudentResume[];
  initialAnalyses: ResumeAnalysisRecord[];
  initialMatches: JobMatchRecord[];
  initialGaps: SkillGapAnalysisRecord[];
  initialTab?: string;
  initialAction?: string;
  migrationWarning: string | null;
}) {
  const startTab: CareerTab =
    initialTab === "analyzer" || initialTab === "matcher" || initialTab === "gaps"
      ? initialTab
      : "builder";
  const [tab, setTab] = React.useState<CareerTab>(startTab);
  const [editingOpen, setEditingOpen] = React.useState(false);
  const [resumes, setResumes] = React.useState<StudentResume[]>(initialResumes);
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialResumes[0]?.id ?? null
  );
  const [analyses, setAnalyses] = React.useState<ResumeAnalysisRecord[]>(initialAnalyses);
  const [matches, setMatches] = React.useState<JobMatchRecord[]>(initialMatches);
  const [gaps, setGaps] = React.useState<SkillGapAnalysisRecord[]>(initialGaps);

  const selectedResume = React.useMemo(
    () => resumes.find((r) => r.id === selectedId) ?? null,
    [resumes, selectedId]
  );

  const [title, setTitle] = React.useState(selectedResume?.title ?? "");
  const [template, setTemplate] = React.useState<ResumeTemplate>(
    selectedResume?.template ?? "classic_editorial"
  );
  const [content, setContent] = React.useState<ResumeContent>(
    selectedResume?.content ?? buildInitialResumeContent(profile)
  );
  const [techSkillsText, setTechSkillsText] = React.useState(
    (selectedResume?.content.technical_skills ?? profile.skills ?? []).join(", ")
  );
  const [softSkillsText, setSoftSkillsText] = React.useState(
    (selectedResume?.content.soft_skills ?? []).join(", ")
  );
  const [achievementsText, setAchievementsText] = React.useState(
    (selectedResume?.content.achievements ?? []).join("\n")
  );
  const [extrasText, setExtrasText] = React.useState(
    (selectedResume?.content.extracurriculars ?? []).join("\n")
  );

  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [onboardingModal, setOnboardingModal] = React.useState<"upload" | "create" | null>(
    initialAction === "upload" || initialAction === "create" ? initialAction : null
  );
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  // Sync URL action/tab triggers (used when JARVIS navigates directly to Upload/Create/Analyzer/Skill Gaps)
  React.useEffect(() => {
    if (initialAction === "upload" || initialAction === "create") {
      setTab("builder");
      setOnboardingModal(initialAction);
    }
    if (initialTab === "analyzer" || initialTab === "matcher" || initialTab === "gaps") {
      setTab(initialTab);
    }
  }, [initialAction, initialTab]);

  // Sync editor state when switching versions
  const hydratingRef = React.useRef(true);
  React.useEffect(() => {
    hydratingRef.current = true;
    if (selectedResume) {
      setTitle(selectedResume.title);
      setTemplate(selectedResume.template);
      setContent(selectedResume.content);
      setTechSkillsText((selectedResume.content.technical_skills ?? []).join(", "));
      setSoftSkillsText((selectedResume.content.soft_skills ?? []).join(", "));
      setAchievementsText((selectedResume.content.achievements ?? []).join("\n"));
      setExtrasText((selectedResume.content.extracurriculars ?? []).join("\n"));
      setSaveState("saved");
      setSaveError(null);
    }
    const timer = window.setTimeout(() => {
      hydratingRef.current = false;
    }, 50);
    return () => window.clearTimeout(timer);
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveResume = React.useCallback(
    async (
      targetId: string,
      nextTitle: string,
      nextTemplate: ResumeTemplate,
      nextContent: ResumeContent
    ) => {
      setSaveState("saving");
      setSaveError(null);
      try {
        const res = await fetch(`/api/resumes/${targetId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: nextTitle.trim() || "Untitled Resume",
            template: nextTemplate,
            content: nextContent,
          }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          resume?: StudentResume;
          error?: string;
          verified?: boolean;
        };
        if (!res.ok || !json.resume || !json.verified) {
          setSaveState("error");
          setSaveError(json.error ?? "Failed to save resume to Supabase.");
          return;
        }
        setResumes((prev) => prev.map((r) => (r.id === targetId ? json.resume! : r)));
        setSaveState("saved");
      } catch {
        setSaveState("error");
        setSaveError("Network error while auto-saving resume.");
      }
    },
    []
  );

  // Debounced auto-save to Supabase whenever content changes
  React.useEffect(() => {
    if (!selectedId || hydratingRef.current) return;
    const timer = window.setTimeout(() => {
      void saveResume(selectedId, title, template, content);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [selectedId, title, template, content, saveResume]);

  function handleOnboardingSaved(newResume: StudentResume) {
    setResumes((prev) => {
      const exists = prev.some((r) => r.id === newResume.id);
      return exists ? prev.map((r) => (r.id === newResume.id ? newResume : r)) : [newResume, ...prev];
    });
    setSelectedId(newResume.id);
    setOnboardingModal(null);
    setEditingOpen(false);
    setTab("builder");
  }

  async function handleDuplicateVersion() {
    if (!selectedResume) return;
    setCreating(true);
    try {
      const res = await fetch("/api/resumes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `${title} (Copy)`,
          template,
          is_primary: false,
          content,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        resume?: StudentResume;
        error?: string;
      };
      if (res.ok && json.resume) {
        setResumes((prev) => [json.resume!, ...prev]);
        setSelectedId(json.resume.id);
      } else {
        setSaveError(json.error ?? "Failed to duplicate resume.");
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleSetPrimary() {
    if (!selectedId) return;
    const res = await fetch(`/api/resumes/${selectedId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_primary: true }),
    });
    if (res.ok) {
      setResumes((prev) => prev.map((r) => ({ ...r, is_primary: r.id === selectedId })));
    }
  }

  async function handleDeleteResume() {
    if (!selectedId) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/resumes/${selectedId}`, { method: "DELETE" });
      if (res.ok) {
        const remaining = resumes.filter((r) => r.id !== selectedId);
        setResumes(remaining);
        setSelectedId(remaining[0]?.id ?? null);
        setDeleteOpen(false);
      } else {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setSaveError(j.error ?? "Failed to delete resume.");
      }
    } finally {
      setDeleting(false);
    }
  }

  // --- AI Analyzer state ---
  const [analyzing, setAnalyzing] = React.useState(false);
  const [analysisError, setAnalysisError] = React.useState<string | null>(null);

  async function handleAnalyzeResume() {
    if (!selectedId) return;
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      // Flush latest edits first
      await saveResume(selectedId, title, template, content);
      const res = await fetch(`/api/resumes/${selectedId}/analyze`, { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as {
        analysis?: ResumeAnalysisRecord;
        error?: string;
        aiWarning?: string | null;
      };
      if (!res.ok || !json.analysis) {
        setAnalysisError(json.error ?? "Resume analysis failed.");
        return;
      }
      if (json.aiWarning) setAnalysisError(json.aiWarning);
      setAnalyses((prev) => [json.analysis!, ...prev]);
    } catch {
      setAnalysisError("Network error while analyzing resume.");
    } finally {
      setAnalyzing(false);
    }
  }

  // --- Job Matcher state ---
  const [jobTitle, setJobTitle] = React.useState("");
  const [companyName, setCompanyName] = React.useState("");
  const [jobDescription, setJobDescription] = React.useState("");
  const [matching, setMatching] = React.useState(false);
  const [matchError, setMatchError] = React.useState<string | null>(null);

  async function handleJobFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) {
      setMatchError("Please upload a text/markdown job description under 200 KB.");
      return;
    }
    const text = await file.text();
    setJobDescription(text);
    setMatchError(null);
  }

  async function handleRunMatch(e: React.FormEvent) {
    e.preventDefault();
    setMatching(true);
    setMatchError(null);
    try {
      const res = await fetch("/api/career/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resume_id: selectedId,
          job_title: jobTitle,
          company_name: companyName,
          job_description: jobDescription,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        match?: JobMatchRecord;
        error?: string;
        aiWarning?: string | null;
      };
      if (!res.ok || !json.match) {
        setMatchError(json.error ?? "Job description matching failed.");
        return;
      }
      if (json.aiWarning) setMatchError(json.aiWarning);
      setMatches((prev) => [json.match!, ...prev]);
    } catch {
      setMatchError("Network error while running job match.");
    } finally {
      setMatching(false);
    }
  }

  // --- Skill Gap state ---
  const [targetRole, setTargetRole] = React.useState("");
  const [gapJobDescription, setGapJobDescription] = React.useState("");
  const [gapLoading, setGapLoading] = React.useState(false);
  const [gapError, setGapError] = React.useState<string | null>(null);

  async function handleRunSkillGap(e: React.FormEvent) {
    e.preventDefault();
    setGapLoading(true);
    setGapError(null);
    try {
      const res = await fetch("/api/career/skill-gap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resume_id: selectedId,
          target_role: targetRole,
          job_description: gapJobDescription.trim() || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        analysis?: SkillGapAnalysisRecord;
        error?: string;
        aiWarning?: string | null;
      };
      if (!res.ok || !json.analysis) {
        setGapError(json.error ?? "Skill gap analysis failed.");
        return;
      }
      if (json.aiWarning) setGapError(json.aiWarning);
      setGaps((prev) => [json.analysis!, ...prev]);
    } catch {
      setGapError("Network error while running skill gap analysis.");
    } finally {
      setGapLoading(false);
    }
  }

  const updatePersonal = (field: keyof ResumeContent["personal"], val: string) => {
    setContent((prev) => ({ ...prev, personal: { ...prev.personal, [field]: val } }));
  };

  return (
    <div className="space-y-6">
      <header className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
            Phase 2 · Career Workspace
          </p>
          <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
            Resume &amp; Career
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Build versioned resumes, export crisp PDFs, evaluate with Gemini, and map your skill gaps honestly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selectedResume && tab === "builder" && (
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Export PDF / Print
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setTab("builder");
              setOnboardingModal("upload");
            }}
          >
            <Upload className="h-4 w-4" />
            Upload PDF / DOCX
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setTab("builder");
              setOnboardingModal("create");
            }}
          >
            <Plus className="h-4 w-4" />
            New resume
          </Button>
        </div>
      </header>

      {migrationWarning && (
        <Alert variant="warning" title="Database migration required" className="no-print">
          {migrationWarning}
        </Alert>
      )}

      {saveError && (
        <Alert variant="danger" className="no-print">
          {saveError}
        </Alert>
      )}

      {resumes.length > 0 && !onboardingModal && (
        <div className="no-print">
          <TabsBar
            active={tab}
            onChange={setTab}
            tabs={[
              { value: "builder", label: "My Resume", icon: <FileText className="h-4 w-4" />, badge: resumes.length },
              { value: "analyzer", label: "AI Analyzer", icon: <Sparkles className="h-4 w-4" />, badge: analyses.length },
              { value: "matcher", label: "Job Match", icon: <Briefcase className="h-4 w-4" />, badge: matches.length },
              { value: "gaps", label: "Skill Gaps", icon: <Target className="h-4 w-4" />, badge: gaps.length },
            ]}
          />
        </div>
      )}

      {/* TAB 1: RESUME BUILDER */}
      {tab === "builder" && (
        <div className="space-y-5">
          {onboardingModal ? (
            <ResumeOnboardingPanel
              profile={profile}
              isFirstResume={resumes.length === 0}
              initialMode={onboardingModal}
              onSaved={handleOnboardingSaved}
              onCancel={() => setOnboardingModal(null)}
            />
          ) : resumes.length === 0 ? (
            <ResumeOnboardingPanel
              profile={profile}
              isFirstResume
              initialMode="choice"
              onSaved={handleOnboardingSaved}
            />
          ) : (
            <>
              {/* Focused resume overview & action bar (progressive disclosure) */}
              <Card className="no-print">
                <CardContent className="p-4 flex flex-wrap items-end justify-between gap-4">
                  <div className="flex flex-wrap items-end gap-3 flex-1 min-w-[260px]">
                    <div className="w-full sm:w-60">
                      <Select
                        label="Resume version"
                        value={selectedId ?? ""}
                        onChange={(e) => setSelectedId(e.target.value)}
                      >
                        {resumes.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.title}
                            {r.is_primary ? " (Primary)" : ""}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="w-full sm:w-48">
                      <Select
                        label="Template"
                        value={template}
                        onChange={(e) => setTemplate(e.target.value as ResumeTemplate)}
                      >
                        {TEMPLATES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </Select>
                    </div>
                    {selectedResume?.source_file_name && (
                      <div className="pb-2">
                        <Badge variant="emerald">
                          Imported: {selectedResume.source_file_name}
                        </Badge>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-ink-muted mr-1">
                      {saveState === "saving"
                        ? "Saving..."
                        : saveState === "saved"
                        ? "Saved"
                        : saveState === "error"
                        ? "Save failed"
                        : "Ready"}
                    </span>
                    <Button
                      size="sm"
                      variant={editingOpen ? "primary" : "outline"}
                      onClick={() => setEditingOpen((v) => !v)}
                    >
                      {editingOpen ? "Done editing" : "Edit resume"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setTab("analyzer")}
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Analyze
                    </Button>
                    {!selectedResume?.is_primary && (
                      <Button variant="ghost" size="sm" onClick={() => void handleSetPrimary()}>
                        Set primary
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={creating}
                      onClick={() => void handleDuplicateVersion()}
                    >
                      Duplicate
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteOpen(true)}
                      className="text-danger hover:bg-danger-soft/50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Editor column shown ONLY when student clicks Edit Resume */}
                <div className={editingOpen ? "no-print xl:col-span-6 space-y-4 page-enter" : "hidden"}>
                  <Card>
                    <CardHeader>
                      <div>
                        <CardTitle>Resume Title &amp; Personal Details</CardTitle>
                        <CardDescription>Auto-saves securely to Supabase.</CardDescription>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <Input
                        label="Version title"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                          label="Full name"
                          value={content.personal.full_name}
                          onChange={(e) => updatePersonal("full_name", e.target.value)}
                        />
                        <Input
                          label="Headline"
                          placeholder="e.g. Final-Year CS Undergraduate"
                          value={content.personal.headline}
                          onChange={(e) => updatePersonal("headline", e.target.value)}
                        />
                        <Input
                          label="Email"
                          value={content.personal.email}
                          onChange={(e) => updatePersonal("email", e.target.value)}
                        />
                        <Input
                          label="Phone"
                          value={content.personal.phone}
                          onChange={(e) => updatePersonal("phone", e.target.value)}
                        />
                        <Input
                          label="Location"
                          placeholder="City, Country"
                          value={content.personal.location}
                          onChange={(e) => updatePersonal("location", e.target.value)}
                        />
                        <Input
                          label="LinkedIn URL"
                          value={content.personal.linkedin_url}
                          onChange={(e) => updatePersonal("linkedin_url", e.target.value)}
                        />
                        <Input
                          label="GitHub URL"
                          value={content.personal.github_url}
                          onChange={(e) => updatePersonal("github_url", e.target.value)}
                        />
                        <Input
                          label="Portfolio URL"
                          value={content.personal.portfolio_url}
                          onChange={(e) => updatePersonal("portfolio_url", e.target.value)}
                        />
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Professional Summary</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Textarea
                        placeholder="Summarize your real background, focus areas, and career direction in 2–4 crisp sentences."
                        value={content.summary}
                        onChange={(e) => setContent((p) => ({ ...p, summary: e.target.value }))}
                      />
                    </CardContent>
                  </Card>

                  {/* Education */}
                  <Card>
                    <CardHeader>
                      <CardTitle>Education</CardTitle>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setContent((p) => ({
                            ...p,
                            education: [
                              ...p.education,
                              {
                                id: newId("edu"),
                                institution: "",
                                degree: "",
                                field: "",
                                start_date: "",
                                end_date: "",
                                gpa: "",
                                highlights: "",
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {content.education.map((edu, idx) => (
                        <div key={edu.id} className="rounded-[var(--radius-md)] border border-border-subtle p-3.5 space-y-2.5 bg-canvas-subtle/40">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-semibold text-ink-muted">Education #{idx + 1}</span>
                            <button
                              type="button"
                              className="text-xs text-danger hover:underline cursor-pointer"
                              onClick={() =>
                                setContent((p) => ({
                                  ...p,
                                  education: p.education.filter((x) => x.id !== edu.id),
                                }))
                              }
                            >
                              Remove
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <Input
                              label="Institution"
                              value={edu.institution}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  education: p.education.map((x) =>
                                    x.id === edu.id ? { ...x, institution: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                            <Input
                              label="Degree"
                              value={edu.degree}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  education: p.education.map((x) =>
                                    x.id === edu.id ? { ...x, degree: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                            <Input
                              label="Field / Major"
                              value={edu.field}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  education: p.education.map((x) =>
                                    x.id === edu.id ? { ...x, field: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                            <Input
                              label="GPA / Percentage"
                              value={edu.gpa}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  education: p.education.map((x) =>
                                    x.id === edu.id ? { ...x, gpa: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                            <Input
                              label="Start"
                              placeholder="2023"
                              value={edu.start_date}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  education: p.education.map((x) =>
                                    x.id === edu.id ? { ...x, start_date: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                            <Input
                              label="End / Expected"
                              placeholder="2027"
                              value={edu.end_date}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  education: p.education.map((x) =>
                                    x.id === edu.id ? { ...x, end_date: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                          </div>
                          <Textarea
                            label="Relevant coursework / highlights"
                            className="min-h-[70px]"
                            value={edu.highlights}
                            onChange={(e) =>
                              setContent((p) => ({
                                ...p,
                                education: p.education.map((x) =>
                                  x.id === edu.id ? { ...x, highlights: e.target.value } : x
                                ),
                              }))
                            }
                          />
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  {/* Skills */}
                  <Card>
                    <CardHeader>
                      <CardTitle>Skills</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <Input
                        label="Technical skills (comma-separated)"
                        value={techSkillsText}
                        onChange={(e) => {
                          setTechSkillsText(e.target.value);
                          setContent((p) => ({
                            ...p,
                            technical_skills: parseCommaList(e.target.value),
                          }));
                        }}
                        placeholder="TypeScript, React, Python, SQL"
                      />
                      <Input
                        label="Soft skills (comma-separated)"
                        value={softSkillsText}
                        onChange={(e) => {
                          setSoftSkillsText(e.target.value);
                          setContent((p) => ({
                            ...p,
                            soft_skills: parseCommaList(e.target.value),
                          }));
                        }}
                        placeholder="Technical Writing, Team Collaboration, Presentation"
                      />
                    </CardContent>
                  </Card>

                  {/* Projects */}
                  <Card>
                    <CardHeader>
                      <CardTitle>Projects</CardTitle>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setContent((p) => ({
                            ...p,
                            projects: [
                              ...p.projects,
                              {
                                id: newId("proj"),
                                name: "",
                                role: "",
                                tech_stack: "",
                                url: "",
                                start_date: "",
                                end_date: "",
                                description: "",
                              },
                            ],
                          }))
                        }
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {content.projects.length === 0 && (
                        <p className="text-xs text-ink-muted">No project entries added yet.</p>
                      )}
                      {content.projects.map((pr, idx) => (
                        <div key={pr.id} className="rounded-[var(--radius-md)] border border-border-subtle p-3.5 space-y-2.5 bg-canvas-subtle/40">
                          <div className="flex justify-between">
                            <span className="text-xs font-semibold text-ink-muted">Project #{idx + 1}</span>
                            <button
                              type="button"
                              className="text-xs text-danger hover:underline cursor-pointer"
                              onClick={() =>
                                setContent((p) => ({
                                  ...p,
                                  projects: p.projects.filter((x) => x.id !== pr.id),
                                }))
                              }
                            >
                              Remove
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <Input
                              label="Project name"
                              value={pr.name}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  projects: p.projects.map((x) =>
                                    x.id === pr.id ? { ...x, name: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                            <Input
                              label="Role"
                              value={pr.role}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  projects: p.projects.map((x) =>
                                    x.id === pr.id ? { ...x, role: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                            <Input
                              label="Tech stack"
                              value={pr.tech_stack}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  projects: p.projects.map((x) =>
                                    x.id === pr.id ? { ...x, tech_stack: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                            <Input
                              label="Link"
                              value={pr.url}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  projects: p.projects.map((x) =>
                                    x.id === pr.id ? { ...x, url: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                          </div>
                          <Textarea
                            label="Impact & description"
                            className="min-h-[76px]"
                            value={pr.description}
                            onChange={(e) =>
                              setContent((p) => ({
                                ...p,
                                projects: p.projects.map((x) =>
                                  x.id === pr.id ? { ...x, description: e.target.value } : x
                                ),
                              }))
                            }
                          />
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  {/* Internships & Work Experience */}
                  {(["internships", "work_experience"] as const).map((section) => (
                    <Card key={section}>
                      <CardHeader>
                        <CardTitle>
                          {section === "internships" ? "Internships" : "Work Experience"}
                        </CardTitle>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setContent((p) => ({
                              ...p,
                              [section]: [
                                ...p[section],
                                {
                                  id: newId(section === "internships" ? "int" : "exp"),
                                  organization: "",
                                  role: "",
                                  location: "",
                                  start_date: "",
                                  end_date: "",
                                  current: false,
                                  description: "",
                                },
                              ],
                            }))
                          }
                        >
                          <Plus className="h-3.5 w-3.5" /> Add
                        </Button>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {content[section].length === 0 && (
                          <p className="text-xs text-ink-muted">No entries added yet.</p>
                        )}
                        {content[section].map((ex, idx) => (
                          <div key={ex.id} className="rounded-[var(--radius-md)] border border-border-subtle p-3.5 space-y-2.5 bg-canvas-subtle/40">
                            <div className="flex justify-between">
                              <span className="text-xs font-semibold text-ink-muted">
                                Entry #{idx + 1}
                              </span>
                              <button
                                type="button"
                                className="text-xs text-danger hover:underline cursor-pointer"
                                onClick={() =>
                                  setContent((p) => ({
                                    ...p,
                                    [section]: p[section].filter((x) => x.id !== ex.id),
                                  }))
                                }
                              >
                                Remove
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <Input
                                label="Organization"
                                value={ex.organization}
                                onChange={(e) =>
                                  setContent((p) => ({
                                    ...p,
                                    [section]: p[section].map((x) =>
                                      x.id === ex.id ? { ...x, organization: e.target.value } : x
                                    ),
                                  }))
                                }
                              />
                              <Input
                                label="Role"
                                value={ex.role}
                                onChange={(e) =>
                                  setContent((p) => ({
                                    ...p,
                                    [section]: p[section].map((x) =>
                                      x.id === ex.id ? { ...x, role: e.target.value } : x
                                    ),
                                  }))
                                }
                              />
                              <Input
                                label="Start"
                                placeholder="May 2026"
                                value={ex.start_date}
                                onChange={(e) =>
                                  setContent((p) => ({
                                    ...p,
                                    [section]: p[section].map((x) =>
                                      x.id === ex.id ? { ...x, start_date: e.target.value } : x
                                    ),
                                  }))
                                }
                              />
                              <Input
                                label="End"
                                placeholder="Aug 2026"
                                disabled={ex.current}
                                value={ex.end_date}
                                onChange={(e) =>
                                  setContent((p) => ({
                                    ...p,
                                    [section]: p[section].map((x) =>
                                      x.id === ex.id ? { ...x, end_date: e.target.value } : x
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <Textarea
                              label="Key responsibilities & outcomes"
                              className="min-h-[72px]"
                              value={ex.description}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  [section]: p[section].map((x) =>
                                    x.id === ex.id ? { ...x, description: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  ))}

                  {/* Certifications */}
                  <Card>
                    <CardHeader>
                      <CardTitle>Certifications</CardTitle>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setContent((p) => ({
                            ...p,
                            certifications: [
                              ...p.certifications,
                              { id: newId("cert"), name: "", issuer: "", date: "", url: "" },
                            ],
                          }))
                        }
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {content.certifications.length === 0 && (
                        <p className="text-xs text-ink-muted">No certifications added yet.</p>
                      )}
                      {content.certifications.map((cert) => (
                        <div key={cert.id} className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-[var(--radius-md)] border border-border-subtle p-3 bg-canvas-subtle/40">
                          <Input
                            label="Certification"
                            value={cert.name}
                            onChange={(e) =>
                              setContent((p) => ({
                                ...p,
                                certifications: p.certifications.map((x) =>
                                  x.id === cert.id ? { ...x, name: e.target.value } : x
                                ),
                              }))
                            }
                          />
                          <Input
                            label="Issuer"
                            value={cert.issuer}
                            onChange={(e) =>
                              setContent((p) => ({
                                ...p,
                                certifications: p.certifications.map((x) =>
                                  x.id === cert.id ? { ...x, issuer: e.target.value } : x
                                ),
                              }))
                            }
                          />
                          <div className="flex items-end gap-2">
                            <Input
                              label="Date"
                              placeholder="2026"
                              value={cert.date}
                              onChange={(e) =>
                                setContent((p) => ({
                                  ...p,
                                  certifications: p.certifications.map((x) =>
                                    x.id === cert.id ? { ...x, date: e.target.value } : x
                                  ),
                                }))
                              }
                            />
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-danger mb-1"
                              onClick={() =>
                                setContent((p) => ({
                                  ...p,
                                  certifications: p.certifications.filter((x) => x.id !== cert.id),
                                }))
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  {/* Achievements & Extracurriculars */}
                  <Card>
                    <CardHeader>
                      <CardTitle>Achievements &amp; Extracurriculars</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <Textarea
                        label="Achievements (one per line)"
                        value={achievementsText}
                        onChange={(e) => {
                          setAchievementsText(e.target.value);
                          setContent((p) => ({ ...p, achievements: linesToArray(e.target.value) }));
                        }}
                      />
                      <Textarea
                        label="Extracurricular activities (one per line)"
                        value={extrasText}
                        onChange={(e) => {
                          setExtrasText(e.target.value);
                          setContent((p) => ({
                            ...p,
                            extracurriculars: linesToArray(e.target.value),
                          }));
                        }}
                      />
                    </CardContent>
                  </Card>
                </div>

                {/* Live printable preview column — expands cleanly when editor is collapsed */}
                <div className={editingOpen ? "xl:col-span-6 xl:sticky xl:top-6" : "xl:col-span-10 xl:col-start-2"}>
                  <ResumePreview content={content} template={template} />
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: AI RESUME ANALYZER */}
      {tab === "analyzer" && (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>AI Resume Analyzer (Gemini)</CardTitle>
                <CardDescription>
                  Evaluates your actual saved resume for clarity, structure, completeness, and relevance without inventing experience.
                </CardDescription>
              </div>
              <Button
                disabled={!selectedId}
                loading={analyzing}
                onClick={() => void handleAnalyzeResume()}
              >
                <Sparkles className="h-4 w-4" />
                Analyze selected resume
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {!selectedId && (
                <Alert variant="warning">
                  Create and save a resume in the Resume Builder tab first.
                </Alert>
              )}
              {analysisError && <Alert variant="danger">{analysisError}</Alert>}
              {selectedResume && (
                <p className="text-xs text-ink-muted">
                  Active resume: <strong className="text-ink">{selectedResume.title}</strong>
                </p>
              )}
            </CardContent>
          </Card>

          {analyses.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="No resume analyses saved yet"
              description="Run an analysis on your actual resume content to see clarity, structure, completeness, and actionable recommendations."
            />
          ) : (
            <div className="space-y-4">
              {analyses.map((a) => (
                <Card key={a.id}>
                  <CardHeader>
                    <div>
                      <CardTitle>Evaluation · {formatShortDate(a.created_at)}</CardTitle>
                      <CardDescription>Model: {a.model_used}</CardDescription>
                    </div>
                    {a.overall_score !== null && (
                      <Badge variant={a.overall_score >= 75 ? "success" : "gold"}>
                        {a.overall_score} / 100
                      </Badge>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    {a.overall_score !== null && <ProgressBar value={a.overall_score} />}
                    <p className="text-ink-secondary leading-relaxed">{a.summary}</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {a.clarity_notes && (
                        <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/50 p-3">
                          <p className="font-semibold text-ink mb-1">Clarity</p>
                          <p className="text-ink-secondary">{a.clarity_notes}</p>
                        </div>
                      )}
                      {a.structure_notes && (
                        <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/50 p-3">
                          <p className="font-semibold text-ink mb-1">Structure</p>
                          <p className="text-ink-secondary">{a.structure_notes}</p>
                        </div>
                      )}
                      {a.completeness_notes && (
                        <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/50 p-3">
                          <p className="font-semibold text-ink mb-1">Completeness</p>
                          <p className="text-ink-secondary">{a.completeness_notes}</p>
                        </div>
                      )}
                      {a.relevance_notes && (
                        <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/50 p-3">
                          <p className="font-semibold text-ink mb-1">Relevance</p>
                          <p className="text-ink-secondary">{a.relevance_notes}</p>
                        </div>
                      )}
                      {a.formatting_feedback && (
                        <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/50 p-3">
                          <p className="font-semibold text-ink mb-1">Formatting Feedback</p>
                          <p className="text-ink-secondary">{a.formatting_feedback}</p>
                        </div>
                      )}
                      {a.content_feedback && (
                        <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/50 p-3">
                          <p className="font-semibold text-ink mb-1">Content Feedback</p>
                          <p className="text-ink-secondary">{a.content_feedback}</p>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 pt-2 border-t border-border-subtle">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-success mb-1.5">Strengths</p>
                        <ul className="list-disc pl-4 space-y-1 text-xs text-ink-secondary">
                          {a.strengths.map((s, i) => <li key={i}>{s}</li>)}
                        </ul>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-danger mb-1.5">Weaknesses</p>
                        <ul className="list-disc pl-4 space-y-1 text-xs text-ink-secondary">
                          {(a.weaknesses ?? []).length > 0 ? (
                            (a.weaknesses ?? []).map((w, i) => <li key={i}>{w}</li>)
                          ) : (
                            <li className="list-none text-ink-muted">None listed</li>
                          )}
                        </ul>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-warning mb-1.5">Missing Info</p>
                        <ul className="list-disc pl-4 space-y-1 text-xs text-ink-secondary">
                          {a.missing_info.map((m, i) => <li key={i}>{m}</li>)}
                        </ul>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-emerald mb-1.5">Recommendations</p>
                        <ul className="list-disc pl-4 space-y-1 text-xs text-ink-secondary">
                          {a.recommendations.map((r, i) => <li key={i}>{r}</li>)}
                        </ul>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: JOB DESCRIPTION MATCHER */}
      {tab === "matcher" && (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Job Description Matcher</CardTitle>
                <CardDescription>
                  Paste or upload a real job description (.txt/.md) to compare against your saved resume and profile.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRunMatch} className="space-y-4">
                {matchError && <Alert variant="danger">{matchError}</Alert>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Job title (optional)"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. Junior Software Engineer"
                  />
                  <Input
                    label="Company (optional)"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Acme Technologies"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[13px] font-medium text-ink-secondary">
                    Job description
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald hover:underline cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    Upload .txt / .md
                    <input
                      type="file"
                      accept=".txt,.md,text/plain,text/markdown"
                      className="sr-only"
                      onChange={(e) => void handleJobFileUpload(e)}
                    />
                  </label>
                </div>
                <Textarea
                  className="min-h-[150px]"
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste the complete job description here..."
                  required
                />
                <Button type="submit" loading={matching}>
                  <Briefcase className="h-4 w-4" />
                  Compare with my resume
                </Button>
              </form>
            </CardContent>
          </Card>

          {matches.map((m) => (
            <Card key={m.id}>
              <CardHeader>
                <div>
                  <CardTitle>
                    {m.job_title || "Job Match"}
                    {m.company_name ? ` · ${m.company_name}` : ""}
                  </CardTitle>
                  <CardDescription>
                    {formatShortDate(m.created_at)} · Model: {m.model_used}
                  </CardDescription>
                </div>
                <Badge variant={m.match_score >= 70 ? "success" : "gold"}>
                  {m.match_score}% match
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <ProgressBar value={m.match_score} />
                <p className="text-ink-secondary leading-relaxed">{m.explanation}</p>
                {m.qualification_match && (
                  <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/50 p-3 text-xs">
                    <p className="font-semibold text-ink mb-0.5">Qualification Match</p>
                    <p className="text-ink-secondary">{m.qualification_match}</p>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-success mb-1.5">Matching Skills</p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.matching_skills.length > 0 ? (
                        m.matching_skills.map((s) => (
                          <Badge key={s} variant="success">
                            <CheckCircle2 className="h-3 w-3" /> {s}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-ink-muted">None identified</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-danger mb-1.5">Missing Skills</p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.missing_skills.length > 0 ? (
                        m.missing_skills.map((s) => (
                          <Badge key={s} variant="danger">{s}</Badge>
                        ))
                      ) : (
                        <span className="text-xs text-ink-muted">No gaps flagged</span>
                      )}
                    </div>
                  </div>
                </div>
                {m.recommendations.length > 0 && (
                  <div className="border-t border-border-subtle pt-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-emerald mb-1.5">Recommendations</p>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-ink-secondary">
                      {m.recommendations.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* TAB 4: SKILL GAP ANALYSIS */}
      {tab === "gaps" && (
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Skill Gap Analysis</CardTitle>
                <CardDescription>
                  Compare a target career role against your verified profile skills and saved resume.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRunSkillGap} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3 items-end">
                  <div className="flex-1 w-full">
                    <Input
                      label="Target role"
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      placeholder="e.g. Full-Stack Developer, Backend Developer, Data Analyst, ML Engineer"
                      required
                    />
                  </div>
                  <Button type="submit" loading={gapLoading}>
                    <Target className="h-4 w-4" />
                    Analyze skill gaps
                  </Button>
                </div>
                <Textarea
                  label="Optional job description (recommended for custom or unlisted roles)"
                  value={gapJobDescription}
                  onChange={(e) => setGapJobDescription(e.target.value)}
                  placeholder="Paste a job description to derive exact requirements instead of relying on built-in role matrices."
                  className="min-h-[84px]"
                />
              </form>
              {gapError && <Alert variant="danger" className="mt-3">{gapError}</Alert>}
            </CardContent>
          </Card>

          {gaps.map((g) => (
            <Card key={g.id}>
              <CardHeader>
                <div>
                  <CardTitle>{g.target_role}</CardTitle>
                  <CardDescription>
                    Analyzed {formatShortDate(g.created_at)} · Model: {g.model_used}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-success mb-1.5">Existing Skills</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(g.current_skills.length > 0 ? g.current_skills : g.strengths).map((s) => (
                        <Badge key={s} variant="emerald">{s}</Badge>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-gold-hover mb-1.5">Partially Matching</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(g.partially_matching_skills ?? []).length > 0 ? (
                        (g.partially_matching_skills ?? []).map((s) => (
                          <Badge key={s} variant="gold">{s}</Badge>
                        ))
                      ) : (
                        <span className="text-xs text-ink-muted">None flagged</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-warning mb-1.5">Missing Skills</p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.skill_gaps.map((s) => <Badge key={s} variant="warning">{s}</Badge>)}
                    </div>
                  </div>
                </div>
                {(g.improvement_plan ?? []).length > 0 && (
                  <div className="border-t border-border-subtle pt-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-emerald mb-1.5">Practical Improvement Plan</p>
                    <ol className="list-decimal pl-5 space-y-1 text-xs text-ink-secondary">
                      {(g.improvement_plan ?? []).map((step, i) => <li key={i}>{step}</li>)}
                    </ol>
                  </div>
                )}
                {g.recommended_resources.length > 0 && (
                  <div className="border-t border-border-subtle pt-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-emerald mb-2">Recommended Resources</p>
                    <ul className="space-y-2 text-xs">
                      {g.recommended_resources.map((resItem, i) => (
                        <li key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-border-subtle bg-canvas-subtle/40 px-3 py-2">
                          <div>
                            <p className="font-semibold text-ink">{resItem.title}</p>
                            <p className="text-ink-muted">{resItem.reason}</p>
                          </div>
                          {resItem.url && /^https?:\/\//i.test(resItem.url) && (
                            <a
                              href={resItem.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-medium text-emerald hover:underline"
                            >
                              Open <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {g.recommended_projects.length > 0 && (
                  <div className="border-t border-border-subtle pt-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-gold-hover mb-2">Practical Project Ideas</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {g.recommended_projects.map((proj, i) => (
                        <div key={i} className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/40 p-3">
                          <p className="font-semibold text-ink text-xs">{proj.title}</p>
                          <p className="mt-1 text-xs text-ink-secondary">{proj.description}</p>
                          <div className="mt-2 flex flex-wrap gap-1">
                            {proj.skills_practiced.map((sk) => (
                              <Badge key={sk} variant="neutral" className="text-[10.5px]">{sk}</Badge>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete resume version?"
        description={`This permanently removes "${title}" and its linked analysis history from Supabase.`}
        confirmLabel="Delete resume"
        loading={deleting}
        onConfirm={handleDeleteResume}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
