"use client";

import * as React from "react";
import {
  Bookmark,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Plus,
  Trash2,
} from "lucide-react";
import type {
  Opportunity,
  OpportunityAppStatus,
  OpportunityApplication,
  OpportunityType,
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
import { parseCommaList } from "@/utils/cn";

const TYPE_LABELS: Record<OpportunityType, string> = {
  internship: "Internship",
  job: "Job",
  hackathon: "Hackathon",
  fellowship: "Fellowship",
  competition: "Competition",
  student_programme: "Student Programme",
  industry_challenge: "Industry Challenge",
};

const STATUS_OPTIONS: OpportunityAppStatus[] = [
  "interested",
  "preparing",
  "applied",
  "interview",
  "selected",
  "rejected",
  "withdrawn",
];

export function OpportunitiesWorkspace({
  initialOpportunities,
  initialApplications,
  initialType,
  initialTab,
  migrationWarning,
}: {
  initialOpportunities: Opportunity[];
  initialApplications: OpportunityApplication[];
  initialType?: string;
  initialTab?: string;
  migrationWarning: string | null;
}) {
  const [tab, setTab] = React.useState<"discover" | "saved">(
    initialTab === "saved" ? "saved" : "discover"
  );
  const [opportunities, setOpportunities] = React.useState<Opportunity[]>(initialOpportunities);
  const [applications, setApplications] =
    React.useState<OpportunityApplication[]>(initialApplications);
  const [typeFilter, setTypeFilter] = React.useState(initialType || "all");
  const [workModeFilter, setWorkModeFilter] = React.useState("all");
  const [compFilter, setCompFilter] = React.useState("all");
  const [query, setQuery] = React.useState("");
  const [notice, setNotice] = React.useState<{ variant: "success" | "danger"; text: string } | null>(null);

  const [addOpen, setAddOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [org, setOrg] = React.useState("");
  const [oppType, setOppType] = React.useState<OpportunityType>("internship");
  const [desc, setDesc] = React.useState("");
  const [skills, setSkills] = React.useState("");
  const [loc, setLoc] = React.useState("");
  const [mode, setMode] = React.useState<Opportunity["work_mode"]>("remote");
  const [compType, setCompType] = React.useState<Opportunity["compensation_type"]>("unspecified");
  const [compText, setCompText] = React.useState("");
  const [url, setUrl] = React.useState("");
  const [deadline, setDeadline] = React.useState("");

  const [editing, setEditing] = React.useState<OpportunityApplication | null>(null);
  const [editStatus, setEditStatus] = React.useState<OpportunityAppStatus>("interested");
  const [editDeadline, setEditDeadline] = React.useState("");
  const [editFollowUp, setEditFollowUp] = React.useState("");
  const [editNotes, setEditNotes] = React.useState("");

  const appByOppId = React.useMemo(
    () => new Map(applications.map((a) => [a.opportunity_id, a])),
    [applications]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return opportunities.filter((op) => {
      if (typeFilter !== "all" && op.opportunity_type !== typeFilter) return false;
      if (workModeFilter !== "all" && op.work_mode !== workModeFilter) return false;
      if (compFilter !== "all" && op.compensation_type !== compFilter) return false;
      if (q && !`${op.title} ${op.organization} ${op.description} ${op.required_skills.join(" ")}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [opportunities, typeFilter, workModeFilter, compFilter, query]);

  async function handleSaveOpportunity(op: Opportunity) {
    const res = await fetch("/api/opportunities/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        opportunity_id: op.id,
        status: "interested",
        deadline_date: op.deadline_date,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      application?: OpportunityApplication;
      error?: string;
    };
    if (!res.ok || !json.application) {
      setNotice({ variant: "danger", text: json.error ?? "Could not save opportunity." });
      return;
    }
    setApplications((prev) => [json.application!, ...prev.filter((a) => a.id !== json.application!.id)]);
    setNotice({ variant: "success", text: `Saved "${op.title}" to your tracker.` });
  }

  async function handleUpdateTracked(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await fetch("/api/opportunities/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          opportunity_id: editing.opportunity_id,
          status: editStatus,
          deadline_date: editDeadline || null,
          follow_up_date: editFollowUp || null,
          applied_at:
            editStatus === "applied" && !editing.applied_at
              ? new Date().toISOString().slice(0, 10)
              : editing.applied_at,
          notes: editNotes || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        application?: OpportunityApplication;
        error?: string;
      };
      if (!res.ok || !json.application) {
        setNotice({ variant: "danger", text: json.error ?? "Could not update status." });
        return;
      }
      setApplications((prev) => prev.map((a) => (a.id === json.application!.id ? json.application! : a)));
      setEditing(null);
      setNotice({ variant: "success", text: "Opportunity status saved." });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddOpportunity(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/opportunities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          organization: org,
          opportunity_type: oppType,
          description: desc,
          required_skills: parseCommaList(skills),
          location: loc || null,
          work_mode: mode,
          compensation_type: compType,
          compensation_text: compText || null,
          official_url: url,
          deadline_date: deadline || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        opportunity?: Opportunity;
        error?: string;
      };
      if (!res.ok || !json.opportunity) {
        setNotice({ variant: "danger", text: json.error ?? "Could not add opportunity." });
        return;
      }
      setAddOpen(false);
      setTitle(""); setOrg(""); setDesc(""); setSkills(""); setUrl(""); setDeadline("");
      const refreshed = await fetch("/api/opportunities");
      const rJson = (await refreshed.json().catch(() => ({}))) as { opportunities?: Opportunity[] };
      if (rJson.opportunities) setOpportunities(rJson.opportunities);
      setNotice({ variant: "success", text: "Opportunity added and evaluated against your profile." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
            Phase 3 · Internships, Jobs &amp; Challenges
          </p>
          <h1 className="mt-1 font-display text-[30px] sm:text-[34px] font-medium text-ink tracking-[-0.025em]">
            Opportunities
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Verified opportunity portals and your personal tracker with transparent skill-overlap indicators.
          </p>
        </div>
        <Button size="sm" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Add opportunity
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
          { value: "discover", label: "Discover", icon: <Briefcase className="h-4 w-4" />, badge: filtered.length },
          { value: "saved", label: "Application Tracker", icon: <Bookmark className="h-4 w-4" />, badge: applications.length },
        ]}
      />

      {tab === "discover" && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Input label="Search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title, org, or skill" />
              <Select label="Type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="all">All types</option>
                {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <Select label="Work mode" value={workModeFilter} onChange={(e) => setWorkModeFilter(e.target.value)}>
                <option value="all">Any mode</option>
                <option value="remote">Remote</option>
                <option value="onsite">On-site</option>
                <option value="hybrid">Hybrid</option>
              </Select>
              <Select label="Compensation" value={compFilter} onChange={(e) => setCompFilter(e.target.value)}>
                <option value="all">Any</option>
                <option value="paid">Paid</option>
                <option value="stipend">Stipend</option>
                <option value="prize">Prize</option>
                <option value="unpaid">Unpaid</option>
              </Select>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((op) => {
              const tracked = appByOppId.get(op.id);
              const rel = op.relevance;
              const prov = getRecordProvenanceDisplay(op);
              return (
                <Card key={op.id} className="card-interactive flex flex-col">
                  <CardHeader>
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="emerald">{TYPE_LABELS[op.opportunity_type]}</Badge>
                        <Badge variant={prov.variant}>{prov.label}</Badge>
                        {op.work_mode !== "unspecified" && <Badge variant="neutral" className="capitalize">{op.work_mode}</Badge>}
                        {op.compensation_type !== "unspecified" && <Badge variant="gold" className="capitalize">{op.compensation_type}</Badge>}
                        {rel?.score !== null && rel?.score !== undefined && (
                          <Badge variant={rel.score >= 70 ? "success" : "neutral"}>
                            {rel.score}% skill overlap
                          </Badge>
                        )}
                      </div>
                      <CardTitle className="pt-1 leading-snug">{op.title}</CardTitle>
                      <CardDescription>{op.organization}{op.location ? ` · ${op.location}` : ""}</CardDescription>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm flex-1 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <p className="text-ink-secondary leading-relaxed">{op.description}</p>
                      {op.required_skills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {op.required_skills.map((sk) => (
                            <span key={sk} className="rounded-full bg-pale-sage border border-border px-2 py-0.5 text-[11px] text-ink-secondary">
                              {sk}
                            </span>
                          ))}
                        </div>
                      )}
                      {rel && (
                        <p className="text-xs text-ink-muted rounded-[var(--radius-sm)] bg-canvas-subtle/50 border border-border-subtle p-2.5">
                          {rel.explanation}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-x-4 text-[11px] text-ink-muted">
                        <span>
                          Deadline: {formatDeadlineUrgency(op.deadline_date)?.text ?? (op.deadline_date ?? "Check official site")}
                        </span>
                        <span>Source: {op.source_name}</span>
                        <span>
                          {op.user_id || !op.last_verified_at
                            ? "Unverified user entry"
                            : `Directory ref: ${op.last_verified_at.slice(0, 10)}`}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border-subtle">
                      <a href={op.official_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald hover:underline">
                        Official link <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      {tracked ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(tracked);
                            setEditStatus(tracked.status);
                            setEditDeadline(tracked.deadline_date ?? "");
                            setEditFollowUp(tracked.follow_up_date ?? "");
                            setEditNotes(tracked.notes ?? "");
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald" />
                          {tracked.status}
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => void handleSaveOpportunity(op)}>
                          <Bookmark className="h-3.5 w-3.5" />
                          Save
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

      {tab === "saved" && (
        <div className="space-y-3">
          {applications.length === 0 ? (
            <EmptyState
              icon={<Bookmark className="h-5 w-5" />}
              title="No opportunities tracked yet"
              description="Save internships, jobs, hackathons, or programmes to manage stages, deadlines, and notes."
            />
          ) : (
            applications.map((a) => (
              <Card key={a.id}>
                <CardHeader>
                  <div>
                    <Badge variant={a.status === "selected" ? "success" : "emerald"} className="capitalize mb-1">
                      {a.status}
                    </Badge>
                    <CardTitle>{a.opportunity?.title ?? "Opportunity"}</CardTitle>
                    <CardDescription>
                      {a.opportunity?.organization} · Deadline: {a.deadline_date ?? "Unspecified"}
                      {a.follow_up_date ? ` · Follow-up: ${a.follow_up_date}` : ""}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditing(a);
                        setEditStatus(a.status);
                        setEditDeadline(a.deadline_date ?? "");
                        setEditFollowUp(a.follow_up_date ?? "");
                        setEditNotes(a.notes ?? "");
                      }}
                    >
                      Update
                    </Button>
                    <button
                      type="button"
                      className="p-2 text-ink-subtle hover:text-danger cursor-pointer"
                      onClick={async () => {
                        const r = await fetch(`/api/opportunities/applications/${a.id}`, { method: "DELETE" });
                        if (r.ok) setApplications((prev) => prev.filter((x) => x.id !== a.id));
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </CardHeader>
                {a.notes && <CardContent className="pt-0 text-xs text-ink-secondary">{a.notes}</CardContent>}
              </Card>
            ))
          )}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add real opportunity">
        <form onSubmit={handleAddOpportunity} className="space-y-3">
          <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <Input label="Organization" value={org} onChange={(e) => setOrg(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Type" value={oppType} onChange={(e) => setOppType(e.target.value as OpportunityType)}>
              {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select label="Work mode" value={mode} onChange={(e) => setMode(e.target.value as Opportunity["work_mode"])}>
              <option value="remote">Remote</option>
              <option value="onsite">On-site</option>
              <option value="hybrid">Hybrid</option>
              <option value="unspecified">Unspecified</option>
            </Select>
          </div>
          <Textarea label="Description" value={desc} onChange={(e) => setDesc(e.target.value)} required />
          <Input label="Required skills (comma-separated)" value={skills} onChange={(e) => setSkills(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Location" value={loc} onChange={(e) => setLoc(e.target.value)} />
            <Select label="Compensation" value={compType} onChange={(e) => setCompType(e.target.value as Opportunity["compensation_type"])}>
              <option value="unspecified">Unspecified</option>
              <option value="paid">Paid</option>
              <option value="stipend">Stipend</option>
              <option value="prize">Prize</option>
              <option value="unpaid">Unpaid</option>
            </Select>
          </div>
          <Input label="Compensation text (verified only)" value={compText} onChange={(e) => setCompText(e.target.value)} />
          <Input label="Official application URL" type="url" value={url} onChange={(e) => setUrl(e.target.value)} required />
          <Input label="Deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={saving}>Add opportunity</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Update Application Stage">
        <form onSubmit={handleUpdateTracked} className="space-y-3">
          <Select label="Stage" value={editStatus} onChange={(e) => setEditStatus(e.target.value as OpportunityAppStatus)}>
            {STATUS_OPTIONS.map((st) => <option key={st} value={st} className="capitalize">{st}</option>)}
          </Select>
          <Input label="Deadline" type="date" value={editDeadline} onChange={(e) => setEditDeadline(e.target.value)} />
          <Input label="Follow-up date" type="date" value={editFollowUp} onChange={(e) => setEditFollowUp(e.target.value)} />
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
