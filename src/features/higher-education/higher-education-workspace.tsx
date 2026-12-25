"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bookmark,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Lock,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  HigherEdAppStatus,
  HigherEdApplication,
  HigherEdEligibility,
  HigherEdEntryType,
  HigherEdProgram,
} from "@/types/phase3";
import { TabsBar } from "@/components/ui/tabs";
import { Modal } from "@/components/ui/modal";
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
import { getRecordProvenanceDisplay } from "@/lib/phase3/provenance";
import { parseCommaList } from "@/utils/cn";

const ENTRY_LABELS: Record<HigherEdEntryType, string> = {
  university_program: "Postgraduate Programme",
  entrance_exam: "Entrance Examination",
  study_abroad: "Study Abroad",
};

const APP_STATUSES: HigherEdAppStatus[] = [
  "saved",
  "preparing_exam",
  "preparing_application",
  "applied",
  "admitted",
  "waitlisted",
  "rejected",
  "withdrawn",
];

export function HigherEducationLocked({
  eligibility,
}: {
  eligibility: HigherEdEligibility;
}) {
  const [submitting, setSubmitting] = React.useState(false);
  const [status, setStatus] = React.useState(eligibility.verificationStatus);
  const [feedback, setFeedback] = React.useState<{ variant: "success" | "danger"; text: string } | null>(null);

  async function handleRequestVerification() {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/profile/request-verification", { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as {
        status?: HigherEdEligibility["verificationStatus"];
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setFeedback({ variant: "danger", text: json.error ?? "Could not submit verification request." });
        return;
      }
      if (json.status) setStatus(json.status);
      setFeedback({
        variant: "success",
        text: json.message ?? "Verification request submitted as Pending.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <header className="border-b border-border-subtle pb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
          Phase 3 · Final-Year Verification Gate
        </p>
        <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
          Higher Education
        </h1>
      </header>

      <Card className="p-2">
        <CardContent className="p-8 sm:p-10 text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-pale-sage border border-border text-emerald">
            <Lock className="h-6 w-6" />
          </div>
          <Badge variant={status === "rejected" ? "danger" : "gold"} className="capitalize">
            Locked · Status: {status.replaceAll("_", " ")}
          </Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-medium text-ink">
            Requires Verified Final-Year Status
          </h2>
          <p className="mx-auto max-w-xl text-[15px] text-ink-secondary leading-relaxed">
            {eligibility.reason}
          </p>

          <div className="mx-auto max-w-xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-left pt-2">
            <div className="rounded-[var(--radius-md)] border border-border bg-canvas-subtle/60 p-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">Current Year</p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {eligibility.currentAcademicYear !== null ? `Year ${eligibility.currentAcademicYear}` : "Not set"}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-border bg-canvas-subtle/60 p-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">Duration</p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {eligibility.courseDurationYears !== null ? `${eligibility.courseDurationYears} yrs` : "Not set"}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-border bg-canvas-subtle/60 p-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">Expected Grad</p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {eligibility.expectedGraduationYear ?? "Not set"}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-border bg-canvas-subtle/60 p-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-subtle">Verification</p>
              <p className="mt-1 text-sm font-semibold capitalize text-ink">
                {status.replaceAll("_", " ")}
              </p>
            </div>
          </div>

          {feedback && <Alert variant={feedback.variant}>{feedback.text}</Alert>}

          <p className="mx-auto max-w-lg text-xs text-ink-muted leading-relaxed">
            {eligibility.unlockRequirement} Because STUDENT 360 has no admin or faculty portal,
            self-reported profile values cannot auto-verify themselves; verification requires a
            trusted institutional SSO, DigiLocker, or server-side reviewer update.
          </p>

          <div className="pt-2 flex flex-wrap justify-center gap-3">
            {eligibility.isFinalYear && status !== "pending" && status !== "verified" && (
              <Button loading={submitting} onClick={() => void handleRequestVerification()}>
                Request verification
              </Button>
            )}
            <Link href="/profile">
              <Button variant={eligibility.isFinalYear && status !== "pending" ? "outline" : "primary"}>
                Review &amp; Update My Profile
              </Button>
            </Link>
            <Link href="/modules/scholarships">
              <Button variant="outline">Explore Scholarships</Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function HigherEducationWorkspace({
  eligibility,
  initialPrograms,
  initialApplications,
  migrationWarning,
}: {
  eligibility: HigherEdEligibility;
  initialPrograms: HigherEdProgram[];
  initialApplications: HigherEdApplication[];
  migrationWarning: string | null;
}) {
  const [tab, setTab] = React.useState<"explore" | "tracker">("explore");
  const [programs, setPrograms] = React.useState<HigherEdProgram[]>(initialPrograms);
  const [applications, setApplications] =
    React.useState<HigherEdApplication[]>(initialApplications);
  const [filterType, setFilterType] = React.useState("all");
  const [notice, setNotice] = React.useState<{ variant: "success" | "danger"; text: string } | null>(null);

  const [addOpen, setAddOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [entryType, setEntryType] = React.useState<HigherEdEntryType>("university_program");
  const [name, setName] = React.useState("");
  const [institution, setInstitution] = React.useState("");
  const [country, setCountry] = React.useState("India");
  const [desc, setDesc] = React.useState("");
  const [exams, setExams] = React.useState("");
  const [url, setUrl] = React.useState("");
  const [deadline, setDeadline] = React.useState("");

  const [editing, setEditing] = React.useState<HigherEdApplication | null>(null);
  const [editStatus, setEditStatus] = React.useState<HigherEdAppStatus>("saved");
  const [editExamPlan, setEditExamPlan] = React.useState("");
  const [editExamDate, setEditExamDate] = React.useState("");
  const [editDeadline, setEditDeadline] = React.useState("");
  const [editNotes, setEditNotes] = React.useState("");

  const appByProgId = React.useMemo(
    () => new Map(applications.map((a) => [a.program_id, a])),
    [applications]
  );

  const filtered = programs.filter((p) => filterType === "all" || p.entry_type === filterType);

  async function handleSaveProgram(prog: HigherEdProgram) {
    const res = await fetch("/api/higher-education/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        program_id: prog.id,
        status: prog.entry_type === "entrance_exam" ? "preparing_exam" : "saved",
        deadline_date: prog.deadline_date,
        checklist: (prog.required_documents ?? []).map((doc) => ({ label: doc, done: false })),
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      application?: HigherEdApplication;
      error?: string;
    };
    if (!res.ok || !json.application) {
      setNotice({ variant: "danger", text: json.error ?? "Could not save item." });
      return;
    }
    setApplications((prev) => [json.application!, ...prev.filter((x) => x.id !== json.application!.id)]);
    setNotice({ variant: "success", text: `Saved "${prog.name}" to your Higher Education plan.` });
  }

  async function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/higher-education/programs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entry_type: entryType,
          name,
          institution,
          country,
          description: desc,
          entrance_exams: parseCommaList(exams),
          official_url: url,
          deadline_date: deadline || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        program?: HigherEdProgram;
        error?: string;
      };
      if (!res.ok || !json.program) {
        setNotice({ variant: "danger", text: json.error ?? "Could not add programme." });
        return;
      }
      setPrograms((prev) => [json.program!, ...prev]);
      setAddOpen(false);
      setName(""); setInstitution(""); setDesc(""); setExams(""); setUrl(""); setDeadline("");
      setNotice({ variant: "success", text: "Programme saved to your Higher Education list." });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch("/api/higher-education/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          program_id: editing.program_id,
          status: editStatus,
          exam_plan: editExamPlan || null,
          target_exam_date: editExamDate || null,
          deadline_date: editDeadline || null,
          notes: editNotes || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        application?: HigherEdApplication;
        error?: string;
      };
      if (!res.ok || !json.application) {
        setNotice({ variant: "danger", text: json.error ?? "Could not update plan." });
        return;
      }
      setApplications((prev) => prev.map((x) => (x.id === json.application!.id ? json.application! : x)));
      setEditing(null);
      setNotice({ variant: "success", text: "Application plan updated." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
              Phase 3 · Postgraduate &amp; Admissions
            </p>
            <Badge variant="success">
              Unlocked · Year {eligibility.currentAcademicYear} of {eligibility.courseDurationYears}
            </Badge>
          </div>
          <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
            Higher Education
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Entrance examinations, study-abroad portals, and application tracking for verified final-year students.
          </p>
        </div>
        <Button size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Add university / programme
        </Button>
      </header>

      {migrationWarning && (
        <Alert variant="warning" title="Phase 3 migration required">
          {migrationWarning}
        </Alert>
      )}
      {notice && <Alert variant={notice.variant}>{notice.text}</Alert>}

      <TabsBar
        active={tab}
        onChange={setTab}
        tabs={[
          { value: "explore", label: "Exams & Programmes", icon: <GraduationCap className="h-4 w-4" />, badge: filtered.length },
          { value: "tracker", label: "My Applications & Plan", icon: <Bookmark className="h-4 w-4" />, badge: applications.length },
        ]}
      />

      {tab === "explore" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="w-60">
              <option value="all">All categories</option>
              <option value="university_program">Postgraduate Programmes</option>
              <option value="entrance_exam">Entrance Examinations</option>
              <option value="study_abroad">Study Abroad Portals</option>
            </Select>
            <Link href="/modules/scholarships" className="text-xs font-semibold text-emerald hover:underline inline-flex items-center gap-1">
              Connected PG Scholarships <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((prog) => {
              const tracked = appByProgId.get(prog.id);
              const prov = getRecordProvenanceDisplay(prog);
              return (
                <Card key={prog.id} className="card-interactive flex flex-col">
                  <CardHeader>
                    <div className="space-y-1">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="emerald">{ENTRY_LABELS[prog.entry_type]}</Badge>
                        <Badge variant={prov.variant}>{prov.label}</Badge>
                        <Badge variant="neutral">{prog.country}</Badge>
                      </div>
                      <p className="text-[11px] text-ink-subtle">{prov.description}</p>
                      <CardTitle className="pt-1">{prog.name}</CardTitle>
                      <CardDescription>{prog.institution}</CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <p className="text-ink-secondary leading-relaxed">{prog.description}</p>
                      <p className="text-xs text-ink-muted">{prog.eligibility_summary}</p>
                      {prog.entrance_exams.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {prog.entrance_exams.map((ex) => (
                            <Badge key={ex} variant="gold">{ex}</Badge>
                          ))}
                        </div>
                      )}
                      <p className="text-[11px] text-ink-muted">
                        Deadline: {prog.deadline_date ?? "Check official portal"} · Source: {prog.source_name}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border-subtle">
                      <a href={prog.official_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald hover:underline">
                        Official portal <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      {tracked ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(tracked);
                            setEditStatus(tracked.status);
                            setEditExamPlan(tracked.exam_plan ?? "");
                            setEditExamDate(tracked.target_exam_date ?? "");
                            setEditDeadline(tracked.deadline_date ?? "");
                            setEditNotes(tracked.notes ?? "");
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald" />
                          {tracked.status.replaceAll("_", " ")}
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => void handleSaveProgram(prog)}>
                          <Bookmark className="h-3.5 w-3.5" />
                          Save to plan
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {tab === "tracker" && (
        <div className="space-y-3">
          {applications.length === 0 ? (
            <EmptyState
              icon={<GraduationCap className="h-5 w-5" />}
              title="No universities or exams planned yet"
              description="Save entrance exams, study-abroad portals, or add your target university programmes to track deadlines and checklists."
            />
          ) : (
            applications.map((a) => (
              <Card key={a.id}>
                <CardHeader>
                  <div>
                    <Badge variant={a.status === "admitted" ? "success" : "emerald"} className="capitalize mb-1">
                      {a.status.replaceAll("_", " ")}
                    </Badge>
                    <CardTitle>{a.program?.name ?? "Programme"}</CardTitle>
                    <CardDescription>
                      {a.program?.institution} · Deadline: {a.deadline_date ?? "Unspecified"}
                      {a.target_exam_date ? ` · Exam date: ${a.target_exam_date}` : ""}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditing(a);
                        setEditStatus(a.status);
                        setEditExamPlan(a.exam_plan ?? "");
                        setEditExamDate(a.target_exam_date ?? "");
                        setEditDeadline(a.deadline_date ?? "");
                        setEditNotes(a.notes ?? "");
                      }}
                    >
                      Manage
                    </Button>
                    <button
                      type="button"
                      className="p-2 text-ink-subtle hover:text-danger cursor-pointer"
                      onClick={async () => {
                        const r = await fetch(`/api/higher-education/applications/${a.id}`, { method: "DELETE" });
                        if (r.ok) setApplications((prev) => prev.filter((x) => x.id !== a.id));
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </CardHeader>
                {(a.exam_plan || a.notes) && (
                  <CardContent className="pt-0 text-xs text-ink-secondary space-y-1">
                    {a.exam_plan && <p><strong>Exam plan:</strong> {a.exam_plan}</p>}
                    {a.notes && <p>{a.notes}</p>}
                  </CardContent>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add target university or programme">
        <form onSubmit={handleAddCustom} className="space-y-3">
          <Select label="Type" value={entryType} onChange={(e) => setEntryType(e.target.value as HigherEdEntryType)}>
            <option value="university_program">Postgraduate Programme</option>
            <option value="entrance_exam">Entrance Examination</option>
            <option value="study_abroad">Study Abroad</option>
          </Select>
          <Input label="Programme / exam name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="University / conducting body" value={institution} onChange={(e) => setInstitution(e.target.value)} required />
          <Input label="Country" value={country} onChange={(e) => setCountry(e.target.value)} required />
          <Textarea label="Notes / programme overview" value={desc} onChange={(e) => setDesc(e.target.value)} required />
          <Input label="Required entrance exams (comma-separated)" value={exams} onChange={(e) => setExams(e.target.value)} />
          <Input label="Official admissions URL" type="url" value={url} onChange={(e) => setUrl(e.target.value)} required />
          <Input label="Application deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={saving}>Save</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Manage Application Plan">
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <Select label="Status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as HigherEdAppStatus)}>
            {APP_STATUSES.map((st) => <option key={st} value={st} className="capitalize">{st.replaceAll("_", " ")}</option>)}
          </Select>
          <Input label="Exam preparation plan" value={editExamPlan} onChange={(e) => setEditExamPlan(e.target.value)} />
          <Input label="Target exam date" type="date" value={editExamDate} onChange={(e) => setEditExamDate(e.target.value)} />
          <Input label="Application deadline" type="date" value={editDeadline} onChange={(e) => setEditDeadline(e.target.value)} />
          <Textarea label="Notes" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" size="sm" loading={saving}>Save</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
