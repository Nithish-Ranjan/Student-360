"use client";

import * as React from "react";
import {
  Award,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type {
  Scholarship,
  ScholarshipAppStatus,
  ScholarshipApplication,
  ScholarshipCategory,
  ScholarshipEligibilityStatus,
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
import { formatDeadlineUrgency } from "@/utils/deadline";

const CATEGORY_LABELS: Record<ScholarshipCategory, string> = {
  central_govt: "Central Govt",
  state_govt: "State Govt",
  institution: "Institution",
  private: "Private",
  merit: "Merit-Based",
  need_based: "Need-Based",
  minority_category: "Minority / Category",
  postgraduate: "Postgraduate",
  fellowship_grant: "Fellowship / Grant",
};

const ELIGIBILITY_BADGE: Record<
  ScholarshipEligibilityStatus,
  { label: string; variant: "success" | "gold" | "danger" | "neutral" }
> = {
  eligible: { label: "Eligible (profile criteria)", variant: "success" },
  potentially_eligible: { label: "Potentially Eligible — verify details", variant: "gold" },
  not_eligible: { label: "Not Eligible", variant: "danger" },
  unknown: { label: "Eligibility Unknown", variant: "neutral" },
};

const APP_STATUS_OPTIONS: ScholarshipAppStatus[] = [
  "saved",
  "preparing",
  "submitted",
  "under_review",
  "awarded",
  "rejected",
  "withdrawn",
];

function formatDateLabel(iso: string | null | undefined): string {
  if (!iso) return "Check official portal";
  return iso.slice(0, 10);
}

export function ScholarshipsWorkspace({
  initialScholarships,
  initialApplications,
  migrationWarning,
}: {
  initialScholarships: Scholarship[];
  initialApplications: ScholarshipApplication[];
  migrationWarning: string | null;
}) {
  const [tab, setTab] = React.useState<"discover" | "tracker">("discover");
  const [scholarships, setScholarships] = React.useState<Scholarship[]>(initialScholarships);
  const [applications, setApplications] =
    React.useState<ScholarshipApplication[]>(initialApplications);
  const [query, setQuery] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [eligibilityFilter, setEligibilityFilter] = React.useState("all");
  const [gpaInput, setGpaInput] = React.useState("");
  const [notice, setNotice] = React.useState<{ variant: "success" | "danger"; text: string } | null>(null);
  const [rechecking, setRechecking] = React.useState(false);

  // Add scholarship modal
  const [addOpen, setAddOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newProvider, setNewProvider] = React.useState("");
  const [newCategory, setNewCategory] = React.useState<ScholarshipCategory>("private");
  const [newDesc, setNewDesc] = React.useState("");
  const [newBenefits, setNewBenefits] = React.useState("");
  const [newUrl, setNewUrl] = React.useState("");
  const [newDeadline, setNewDeadline] = React.useState("");

  // Edit tracker modal
  const [editingApp, setEditingApp] = React.useState<ScholarshipApplication | null>(null);
  const [editStatus, setEditStatus] = React.useState<ScholarshipAppStatus>("saved");
  const [editDeadline, setEditDeadline] = React.useState("");
  const [editNotes, setEditNotes] = React.useState("");
  const [editOutcome, setEditOutcome] = React.useState("");
  const [editChecklist, setEditChecklist] = React.useState<{ label: string; done: boolean }[]>([]);
  const [newChecklistItem, setNewChecklistItem] = React.useState("");

  const appByScholarshipId = React.useMemo(
    () => new Map(applications.map((a) => [a.scholarship_id, a])),
    [applications]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return scholarships.filter((s) => {
      if (categoryFilter !== "all" && s.category !== categoryFilter) return false;
      if (eligibilityFilter !== "all" && s.eligibility?.status !== eligibilityFilter) return false;
      if (q && !`${s.name} ${s.provider} ${s.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [scholarships, query, categoryFilter, eligibilityFilter]);

  async function handleRecheckEligibility() {
    setRechecking(true);
    setNotice(null);
    try {
      const qs = gpaInput.trim() ? `?gpa=${encodeURIComponent(gpaInput.trim())}` : "";
      const res = await fetch(`/api/scholarships${qs}`);
      const json = (await res.json().catch(() => ({}))) as {
        scholarships?: Scholarship[];
        error?: string;
      };
      if (!res.ok || !json.scholarships) {
        setNotice({ variant: "danger", text: json.error ?? "Could not recalculate eligibility." });
        return;
      }
      setScholarships(json.scholarships);
      setNotice({ variant: "success", text: "Eligibility recalculated from your verified profile." });
    } finally {
      setRechecking(false);
    }
  }

  async function handleTrackScholarship(sch: Scholarship) {
    setNotice(null);
    const defaultChecklist = (sch.required_documents ?? []).map((doc) => ({
      label: doc,
      done: false,
    }));
    const res = await fetch("/api/scholarships/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scholarship_id: sch.id,
        status: "saved",
        deadline_date: sch.deadline_date,
        document_checklist: defaultChecklist,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      application?: ScholarshipApplication;
      error?: string;
    };
    if (!res.ok || !json.application) {
      setNotice({ variant: "danger", text: json.error ?? "Could not save scholarship." });
      return;
    }
    setApplications((prev) => {
      const exists = prev.some((a) => a.id === json.application!.id);
      return exists
        ? prev.map((a) => (a.id === json.application!.id ? json.application! : a))
        : [json.application!, ...prev];
    });
    setNotice({ variant: "success", text: `Saved "${sch.name}" to your Scholarship Tracker.` });
  }

  function openTrackerEditor(app: ScholarshipApplication) {
    setEditingApp(app);
    setEditStatus(app.status);
    setEditDeadline(app.deadline_date ?? "");
    setEditNotes(app.notes ?? "");
    setEditOutcome(app.outcome_notes ?? "");
    setEditChecklist(app.document_checklist ?? []);
    setNewChecklistItem("");
  }

  async function handleSaveApplicationEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingApp) return;
    setSaving(true);
    try {
      const res = await fetch("/api/scholarships/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scholarship_id: editingApp.scholarship_id,
          status: editStatus,
          deadline_date: editDeadline || null,
          document_checklist: editChecklist,
          notes: editNotes || null,
          outcome_notes: editOutcome || null,
          submitted_at:
            editStatus === "submitted" && !editingApp.submitted_at
              ? new Date().toISOString().slice(0, 10)
              : editingApp.submitted_at,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        application?: ScholarshipApplication;
        error?: string;
      };
      if (!res.ok || !json.application) {
        setNotice({ variant: "danger", text: json.error ?? "Could not update tracker." });
        return;
      }
      setApplications((prev) =>
        prev.map((a) => (a.id === json.application!.id ? json.application! : a))
      );
      setEditingApp(null);
      setNotice({ variant: "success", text: "Application progress saved to Supabase." });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteTracked(id: string) {
    const res = await fetch(`/api/scholarships/applications/${id}`, { method: "DELETE" });
    if (res.ok) {
      setApplications((prev) => prev.filter((a) => a.id !== id));
      setNotice({ variant: "success", text: "Removed from tracker." });
    }
  }

  async function handleAddScholarship(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/scholarships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          provider: newProvider,
          category: newCategory,
          description: newDesc,
          financial_benefits: newBenefits || null,
          official_url: newUrl,
          deadline_date: newDeadline || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        scholarship?: Scholarship;
        error?: string;
      };
      if (!res.ok || !json.scholarship) {
        setNotice({ variant: "danger", text: json.error ?? "Could not add scholarship." });
        return;
      }
      setAddOpen(false);
      setNewName("");
      setNewProvider("");
      setNewDesc("");
      setNewBenefits("");
      setNewUrl("");
      setNewDeadline("");
      await handleRecheckEligibility();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
            Phase 3 · Funding &amp; Schemes
          </p>
          <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
            Scholarships &amp; Government Schemes
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Official scholarship portals evaluated strictly against your verified academic profile.
          </p>
        </div>
        <Button size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Add scheme to track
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
          { value: "discover", label: "Discover", icon: <Award className="h-4 w-4" />, badge: filtered.length },
          { value: "tracker", label: "Application Tracker", icon: <Bookmark className="h-4 w-4" />, badge: applications.length },
        ]}
      />

      {tab === "discover" && (
        <div className="space-y-5">
          <Card>
            <CardContent className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4 relative">
                <Input
                  label="Search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name, provider, or keyword"
                />
              </div>
              <div className="md:col-span-3">
                <Select
                  label="Category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="all">All categories</option>
                  {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </Select>
              </div>
              <div className="md:col-span-2">
                <Select
                  label="Eligibility"
                  value={eligibilityFilter}
                  onChange={(e) => setEligibilityFilter(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  <option value="eligible">Eligible</option>
                  <option value="potentially_eligible">Potentially eligible</option>
                  <option value="unknown">Unknown</option>
                  <option value="not_eligible">Not eligible</option>
                </Select>
              </div>
              <div className="md:col-span-3 flex gap-2 items-end">
                <div className="flex-1">
                  <Input
                    label="Optional score (%)"
                    type="number"
                    min="0"
                    max="100"
                    value={gpaInput}
                    onChange={(e) => setGpaInput(e.target.value)}
                    placeholder="e.g. 82"
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  loading={rechecking}
                  onClick={() => void handleRecheckEligibility()}
                >
                  <Search className="h-3.5 w-3.5" />
                  Check
                </Button>
              </div>
            </CardContent>
          </Card>

          <Alert variant="info" title="Official portal status notice">
            Curated entries link directly to verified government and foundation portals. Deadlines,
            award amounts, and income/category cutoffs change each cycle—always confirm final rules on
            the official portal before applying.
          </Alert>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Award className="h-5 w-5" />}
              title="No matching scholarships"
              description="Adjust your filters or add a verified scholarship scheme manually to track it."
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filtered.map((s) => {
                const badge = ELIGIBILITY_BADGE[s.eligibility?.status ?? "unknown"];
                const prov = getRecordProvenanceDisplay(s);
                const tracked = appByScholarshipId.get(s.id);
                return (
                  <Card key={s.id} className="card-interactive flex flex-col">
                    <CardHeader>
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                          <Badge variant="neutral">{CATEGORY_LABELS[s.category]}</Badge>
                          <Badge variant={prov.variant}>{prov.label}</Badge>
                          <Badge variant="neutral" className="uppercase text-[10px]">
                            {s.study_level === "all" ? "All Levels" : s.study_level}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-ink-subtle">{prov.description}</p>
                        <CardTitle className="pt-1 leading-snug">{s.name}</CardTitle>
                        <CardDescription>{s.provider}</CardDescription>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm flex-1 flex flex-col justify-between">
                      <div className="space-y-2.5">
                        <p className="text-ink-secondary leading-relaxed">{s.description}</p>
                        {s.financial_benefits && (
                          <p className="text-xs text-ink">
                            <strong>Benefits:</strong> {s.financial_benefits}
                          </p>
                        )}
                        <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/50 p-3 space-y-1 text-xs">
                          <p className="font-semibold text-ink">Why this status?</p>
                          {(s.eligibility?.reasons ?? []).map((r, i) => (
                            <p key={i} className="text-ink-secondary">• {r}</p>
                          ))}
                          {(s.eligibility?.missingInfo ?? []).map((m, i) => (
                            <p key={`m-${i}`} className="text-gold-hover">• Verify: {m}</p>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-muted">
                          <span>
                            Deadline:{" "}
                            <strong>
                              {formatDeadlineUrgency(s.deadline_date)?.text ?? formatDateLabel(s.deadline_date)}
                            </strong>
                          </span>
                          <span>Source: {s.source_name}</span>
                          <span>
                            {s.user_id || !s.last_verified_at
                              ? "Verification: Unverified (user-submitted)"
                              : `Directory checked: ${formatDateLabel(s.last_verified_at)}`}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border-subtle">
                        <a
                          href={s.official_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald hover:underline"
                        >
                          Official portal <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        {tracked ? (
                          <Button variant="outline" size="sm" onClick={() => openTrackerEditor(tracked)}>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald" />
                            Tracked ({tracked.status.replaceAll("_", " ")})
                          </Button>
                        ) : (
                          <Button size="sm" onClick={() => void handleTrackScholarship(s)}>
                            <Bookmark className="h-3.5 w-3.5" />
                            Save &amp; track
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === "tracker" && (
        <div className="space-y-4">
          {applications.length === 0 ? (
            <EmptyState
              icon={<Bookmark className="h-5 w-5" />}
              title="No scholarships tracked yet"
              description="Save any scholarship from the Discover tab to track deadlines, required documents, submission status, and outcomes."
            />
          ) : (
            applications.map((app) => {
              const doneDocs = (app.document_checklist ?? []).filter((d) => d.done).length;
              const totalDocs = (app.document_checklist ?? []).length;
              return (
                <Card key={app.id}>
                  <CardHeader>
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <Badge variant={app.status === "awarded" ? "success" : "emerald"} className="capitalize">
                          {app.status.replaceAll("_", " ")}
                        </Badge>
                        {totalDocs > 0 && (
                          <Badge variant="neutral">Docs {doneDocs}/{totalDocs}</Badge>
                        )}
                      </div>
                      <CardTitle>{app.scholarship?.name ?? "Scholarship"}</CardTitle>
                      <CardDescription>
                        {app.scholarship?.provider} · Deadline: {formatDateLabel(app.deadline_date)}
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => openTrackerEditor(app)}>
                        Manage
                      </Button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTracked(app.id)}
                        className="p-2 text-ink-subtle hover:text-danger cursor-pointer"
                        aria-label="Remove tracked scholarship"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </CardHeader>
                  {app.notes && (
                    <CardContent className="text-xs text-ink-secondary pt-0">{app.notes}</CardContent>
                  )}
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Add Scholarship Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add scholarship or scheme">
        <form onSubmit={handleAddScholarship} className="space-y-3">
          <Input label="Scholarship name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
          <Input label="Provider / government body" value={newProvider} onChange={(e) => setNewProvider(e.target.value)} required />
          <Select label="Category" value={newCategory} onChange={(e) => setNewCategory(e.target.value as ScholarshipCategory)}>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Textarea label="Description" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} required />
          <Input label="Financial benefits (optional, verified only)" value={newBenefits} onChange={(e) => setNewBenefits(e.target.value)} />
          <Input label="Official application URL" type="url" value={newUrl} onChange={(e) => setNewUrl(e.target.value)} required placeholder="https://..." />
          <Input label="Deadline (optional)" type="date" value={newDeadline} onChange={(e) => setNewDeadline(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={saving}>Save scholarship</Button>
          </div>
        </form>
      </Modal>

      {/* Tracker Editor Modal */}
      <Modal open={Boolean(editingApp)} onClose={() => setEditingApp(null)} title="Manage Scholarship Application">
        <form onSubmit={handleSaveApplicationEdit} className="space-y-3">
          <Select label="Status" value={editStatus} onChange={(e) => setEditStatus(e.target.value as ScholarshipAppStatus)}>
            {APP_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st} className="capitalize">{st.replaceAll("_", " ")}</option>
            ))}
          </Select>
          <Input label="Deadline" type="date" value={editDeadline} onChange={(e) => setEditDeadline(e.target.value)} />
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink">Document checklist</p>
            {editChecklist.map((item, idx) => (
              <label key={idx} className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={(e) =>
                    setEditChecklist((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, done: e.target.checked } : x))
                    )
                  }
                  className="h-4 w-4 accent-emerald"
                />
                <span className={item.done ? "line-through text-ink-subtle" : ""}>{item.label}</span>
              </label>
            ))}
            <div className="flex gap-2">
              <Input
                value={newChecklistItem}
                onChange={(e) => setNewChecklistItem(e.target.value)}
                placeholder="Add required document..."
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!newChecklistItem.trim()) return;
                  setEditChecklist((prev) => [...prev, { label: newChecklistItem.trim(), done: false }]);
                  setNewChecklistItem("");
                }}
              >
                Add
              </Button>
            </div>
          </div>
          <Textarea label="Application notes" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
          <Input label="Outcome notes (optional)" value={editOutcome} onChange={(e) => setEditOutcome(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setEditingApp(null)}>Cancel</Button>
            <Button type="submit" size="sm" loading={saving}>Save progress</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
