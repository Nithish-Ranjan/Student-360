"use client";

import * as React from "react";
import {
  AlertCircle,
  CheckCircle2,
  FilePlus2,
  FileUp,
  Sparkles,
  Upload,
} from "lucide-react";
import type { StudentProfile } from "@/types/database";
import type { ResumeContent, ResumeTemplate, StudentResume } from "@/types/phase2";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { buildInitialResumeContent } from "@/features/career/resume-helpers";
import { parseCommaList } from "@/utils/cn";

interface ParsedDraft {
  title: string;
  content: ResumeContent;
  missing_fields: string[];
  uncertain_fields: string[];
  source_file_path: string | null;
  source_file_name: string;
  source_file_mime: string;
  source_file_hash?: string | null;
  extraction_status?: "manual" | "extracted" | "reviewed";
  model_used: string;
  extracted_char_count: number;
  storage_warning: string | null;
}

const TEMPLATES: { value: ResumeTemplate; label: string; desc: string }[] = [
  { value: "classic_editorial", label: "Classic Editorial", desc: "Centered serif header, forest sage accents" },
  { value: "modern_minimal", label: "Modern Minimal", desc: "Clean left-aligned sans layout" },
  { value: "compact_technical", label: "Compact Technical", desc: "Dense single-page engineering format" },
];

export function ResumeOnboardingPanel({
  profile,
  isFirstResume,
  initialMode = "choice",
  onSaved,
  onCancel,
}: {
  profile: StudentProfile;
  isFirstResume: boolean;
  initialMode?: "choice" | "upload" | "create";
  onSaved: (resume: StudentResume) => void;
  onCancel?: () => void;
}) {
  const [step, setStep] = React.useState<"choice" | "upload" | "review" | "create">(
    initialMode
  );
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [aiConsent, setAiConsent] = React.useState(false);
  const [parsing, setParsing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<ParsedDraft | null>(null);

  // Editable draft fields (shared between review & guided creation)
  const [title, setTitle] = React.useState("Primary Student Resume");
  const [template, setTemplate] = React.useState<ResumeTemplate>("classic_editorial");
  const [content, setContent] = React.useState<ResumeContent>(() =>
    buildInitialResumeContent(profile)
  );
  const [skillsText, setSkillsText] = React.useState((profile.skills ?? []).join(", "));

  const missingProfileFields = React.useMemo(() => {
    const missing: string[] = [];
    if (!profile.phone) missing.push("Phone number");
    if (!profile.college_name) missing.push("College / University");
    if (!profile.course_name) missing.push("Course name");
    if (!profile.degree_type) missing.push("Degree type");
    if (!(profile.skills && profile.skills.length > 0)) missing.push("Technical skills");
    if (!profile.career_goals) missing.push("Career summary / goals");
    return missing;
  }, [profile]);

  async function handleParseUpload(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedFile) {
      setError("Please select a PDF or DOCX resume file first.");
      return;
    }
    if (!aiConsent) {
      setError(
        "Please confirm consent before sending extracted document text to Gemini for structured parsing."
      );
      return;
    }
    setParsing(true);
    try {
      const form = new FormData();
      form.append("file", selectedFile);
      form.append("aiConsent", "true");
      const res = await fetch("/api/resumes/parse-upload", {
        method: "POST",
        body: form,
      });
      const json = (await res.json().catch(() => ({}))) as {
        draft?: ParsedDraft;
        error?: string;
      };
      if (!res.ok || !json.draft) {
        setError(json.error ?? "Could not extract details from that file.");
        return;
      }
      setDraft(json.draft);
      setTitle(json.draft.title);
      setContent(json.draft.content);
      setSkillsText((json.draft.content.technical_skills ?? []).join(", "));
      setStep("review");
    } catch {
      setError("Network error while uploading and parsing your resume.");
    } finally {
      setParsing(false);
    }
  }

  async function handleConfirmSave() {
    setError(null);
    setSaving(true);
    try {
      const finalContent: ResumeContent = {
        ...content,
        technical_skills: parseCommaList(skillsText),
      };
      const res = await fetch("/api/resumes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || "Student Resume",
          template,
          is_primary: isFirstResume,
          content: finalContent,
          source_file_path: draft?.source_file_path ?? null,
          source_file_name: draft?.source_file_name ?? null,
          source_file_mime: draft?.source_file_mime ?? null,
          source_file_hash: draft?.source_file_hash ?? null,
          extraction_status: draft ? "reviewed" : "manual",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        resume?: StudentResume;
        error?: string;
      };
      if (!res.ok || !json.resume) {
        setError(json.error ?? "Could not save resume to Supabase.");
        return;
      }
      onSaved(json.resume);
    } catch {
      setError("Network error while saving resume.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 page-enter">
      {step === "choice" && (
        <div className="space-y-6 py-4">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-gold-hover">
              Intelligent Resume Onboarding
            </p>
            <h2 className="font-display text-3xl font-medium text-ink tracking-[-0.02em]">
              Do you already have a resume?
            </h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              Import an existing PDF or DOCX document for review and editing, or start fresh using verified details from your STUDENT 360 profile. Nothing is created until you confirm.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 max-w-3xl mx-auto">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep("upload");
              }}
              className="card-interactive text-left rounded-[var(--radius-xl)] bg-surface border border-border p-7 space-y-3 cursor-pointer"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-pale-sage text-emerald border border-emerald-border">
                <FileUp className="h-5 w-5" />
              </span>
              <h3 className="font-display text-xl font-medium text-ink">
                Upload Existing Resume
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Upload a PDF or Word (.docx) file. We extract the text, preserve your original document privately, and let you review every parsed field before saving.
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald pt-1">
                PDF &amp; DOCX · Max 5 MB
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setContent(buildInitialResumeContent(profile));
                setSkillsText((profile.skills ?? []).join(", "));
                setTitle("Primary Student Resume");
                setError(null);
                setStep("create");
              }}
              className="card-interactive text-left rounded-[var(--radius-xl)] bg-surface border border-border p-7 space-y-3 cursor-pointer"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-gold-soft text-gold-hover border border-gold-border">
                <FilePlus2 className="h-5 w-5" />
              </span>
              <h3 className="font-display text-xl font-medium text-ink">
                Create New Resume
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                Start with only your verified STUDENT 360 profile fields, choose a clean editorial template, and fill in missing sections at your own pace.
              </p>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald pt-1">
                3 print-ready templates
              </span>
            </button>
          </div>
        </div>
      )}

      {step === "upload" && (
        <Card className="max-w-2xl mx-auto">
          <CardContent className="p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-medium text-ink">
                Upload Existing Resume
              </h2>
              <p className="text-sm text-ink-muted">
                Upload a text-based PDF or DOCX document (max 5 MB). Your original file is kept in private Supabase Storage.
              </p>
            </div>

            {error && <Alert variant="danger">{error}</Alert>}

            <form onSubmit={handleParseUpload} className="space-y-5">
              <label className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] border-2 border-dashed border-soft-sage bg-canvas-subtle/50 px-6 py-9 text-center cursor-pointer hover:border-emerald transition-colors">
                <Upload className="h-6 w-6 text-emerald" />
                <span className="text-sm font-medium text-ink">
                  {selectedFile ? selectedFile.name : "Choose a PDF or DOCX resume"}
                </span>
                <span className="text-xs text-ink-muted">
                  {selectedFile
                    ? `${Math.round(selectedFile.size / 1024)} KB selected`
                    : "Scanned/image-only PDFs are detected honestly (OCR not built in)"}
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="sr-only"
                  onChange={(e) => {
                    setSelectedFile(e.target.files?.[0] ?? null);
                    setError(null);
                  }}
                />
              </label>

              <div className="rounded-[var(--radius-md)] border border-border bg-canvas p-4 text-xs text-ink-secondary leading-relaxed">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiConsent}
                    onChange={(e) => setAiConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-emerald cursor-pointer"
                  />
                  <span>
                    <strong className="text-ink">AI Processing Disclosure &amp; Consent:</strong>{" "}
                    I agree to send the text extracted from this document to the Google Gemini API strictly to structure it into editable resume fields. No details will be fabricated or saved without my review.
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-border-subtle">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => (onCancel ? onCancel() : setStep("choice"))}
                >
                  Back
                </Button>
                <Button type="submit" loading={parsing} disabled={!selectedFile}>
                  <Sparkles className="h-4 w-4" />
                  Extract &amp; review fields
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {step === "review" && draft && (
        <Card className="max-w-3xl mx-auto">
          <CardContent className="p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                <CheckCircle2 className="h-4 w-4" />
                Extracted {draft.extracted_char_count} characters · Model: {draft.model_used}
              </div>
              <h2 className="font-display text-2xl font-medium text-ink">
                Review extracted details before saving
              </h2>
              <p className="text-sm text-ink-muted">
                Source file: <strong className="text-ink">{draft.source_file_name}</strong>. Correct anything below—nothing is saved to Supabase until you confirm.
              </p>
            </div>

            {draft.storage_warning && <Alert variant="warning">{draft.storage_warning}</Alert>}
            {error && <Alert variant="danger">{error}</Alert>}

            {(draft.missing_fields.length > 0 || draft.uncertain_fields.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {draft.missing_fields.length > 0 && (
                  <div className="rounded-[var(--radius-md)] border border-warning-border bg-warning-soft p-3.5 space-y-1">
                    <p className="font-semibold text-warning flex items-center gap-1">
                      <AlertCircle className="h-3.5 w-3.5" /> Missing fields
                    </p>
                    <ul className="list-disc pl-4 text-ink-secondary space-y-0.5">
                      {draft.missing_fields.map((f, i) => <li key={i}>{f}</li>)}
                    </ul>
                  </div>
                )}
                {draft.uncertain_fields.length > 0 && (
                  <div className="rounded-[var(--radius-md)] border border-info-border bg-info-soft p-3.5 space-y-1">
                    <p className="font-semibold text-info">Verify these items</p>
                    <ul className="list-disc pl-4 text-ink-secondary space-y-0.5">
                      {draft.uncertain_fields.map((f, i) => <li key={i}>{f}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Resume version title" value={title} onChange={(e) => setTitle(e.target.value)} />
              <Select
                label="Template"
                value={template}
                onChange={(e) => setTemplate(e.target.value as ResumeTemplate)}
              >
                {TEMPLATES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
              <Input
                label="Full name"
                value={content.personal.full_name}
                onChange={(e) =>
                  setContent((p) => ({ ...p, personal: { ...p.personal, full_name: e.target.value } }))
                }
              />
              <Input
                label="Email"
                value={content.personal.email}
                onChange={(e) =>
                  setContent((p) => ({ ...p, personal: { ...p.personal, email: e.target.value } }))
                }
              />
              <Input
                label="Phone"
                value={content.personal.phone}
                onChange={(e) =>
                  setContent((p) => ({ ...p, personal: { ...p.personal, phone: e.target.value } }))
                }
              />
              <Input
                label="Location"
                value={content.personal.location}
                onChange={(e) =>
                  setContent((p) => ({ ...p, personal: { ...p.personal, location: e.target.value } }))
                }
              />
            </div>

            <Textarea
              label="Professional summary"
              value={content.summary}
              onChange={(e) => setContent((p) => ({ ...p, summary: e.target.value }))}
            />
            <Input
              label="Technical skills (comma-separated)"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
            />

            <p className="text-xs text-ink-muted">
              Parsed sections ready to save: {content.education.length} education ·{" "}
              {content.projects.length} projects · {content.internships.length} internships ·{" "}
              {content.work_experience.length} work experience · {content.certifications.length} certifications.
              (You can refine every entry in the full editor immediately after saving.)
            </p>

            <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-border-subtle">
              <Button variant="outline" size="sm" onClick={() => setStep("upload")}>
                Choose another file
              </Button>
              <Button loading={saving} onClick={() => void handleConfirmSave()}>
                <CheckCircle2 className="h-4 w-4" />
                Confirm &amp; save resume
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === "create" && (
        <Card className="max-w-2xl mx-auto">
          <CardContent className="p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-medium text-ink">
                Create New Resume
              </h2>
              <p className="text-sm text-ink-muted">
                Prefilled strictly with verified details from your STUDENT 360 profile.
              </p>
            </div>

            {error && <Alert variant="danger">{error}</Alert>}

            {missingProfileFields.length > 0 && (
              <Alert variant="info" title="Optional fields you can add now or later">
                {missingProfileFields.join(", ")}
              </Alert>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label="Resume title" value={title} onChange={(e) => setTitle(e.target.value)} />
              <Select
                label="Choose template"
                value={template}
                onChange={(e) => setTemplate(e.target.value as ResumeTemplate)}
              >
                {TEMPLATES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
              <Input
                label="Full name"
                value={content.personal.full_name}
                onChange={(e) =>
                  setContent((p) => ({ ...p, personal: { ...p.personal, full_name: e.target.value } }))
                }
              />
              <Input
                label="Phone"
                value={content.personal.phone}
                onChange={(e) =>
                  setContent((p) => ({ ...p, personal: { ...p.personal, phone: e.target.value } }))
                }
              />
            </div>

            <Textarea
              label="Professional summary / career goal"
              value={content.summary}
              onChange={(e) => setContent((p) => ({ ...p, summary: e.target.value }))}
            />
            <Input
              label="Technical skills (comma-separated)"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
            />

            <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-border-subtle">
              <Button
                variant="outline"
                size="sm"
                onClick={() => (onCancel ? onCancel() : setStep("choice"))}
              >
                Back
              </Button>
              <Button loading={saving} onClick={() => void handleConfirmSave()}>
                Save &amp; open resume editor
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
