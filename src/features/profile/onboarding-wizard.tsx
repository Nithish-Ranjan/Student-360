"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, GraduationCap, Sparkles, TrendingUp, User } from "lucide-react";
import { DEGREE_TYPE_OPTIONS, type StudentProfile } from "@/types/database";
import {
  academicStepSchema,
  developmentStepSchema,
  personalStepSchema,
  progressStepSchema,
} from "@/features/profile/validation";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { cn, parseCommaList } from "@/utils/cn";

const STEPS = [
  { id: 1, title: "Personal", icon: User, desc: "Your core contact details" },
  { id: 2, title: "Academic", icon: GraduationCap, desc: "Institution and degree" },
  { id: 3, title: "Progress", icon: TrendingUp, desc: "Current year and timeline" },
  { id: 4, title: "Development", icon: Sparkles, desc: "Skills, interests & goals" },
] as const;

export function OnboardingWizard({ initialProfile }: { initialProfile: StudentProfile }) {
  const router = useRouter();
  const [step, setStep] = React.useState(1);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  // Form state initialized strictly from saved profile
  const [fullName, setFullName] = React.useState(initialProfile.full_name ?? "");
  const [phone, setPhone] = React.useState(initialProfile.phone ?? "");
  const [collegeName, setCollegeName] = React.useState(initialProfile.college_name ?? "");
  const [courseName, setCourseName] = React.useState(initialProfile.course_name ?? "");
  const [degreeType, setDegreeType] = React.useState(
    initialProfile.degree_type ?? DEGREE_TYPE_OPTIONS[1]!.value
  );
  const [department, setDepartment] = React.useState(initialProfile.department ?? "");
  const [courseDuration, setCourseDuration] = React.useState(
    String(initialProfile.course_duration_years ?? 4)
  );
  const [currentYear, setCurrentYear] = React.useState(
    String(initialProfile.current_academic_year ?? 1)
  );
  const [graduationYear, setGraduationYear] = React.useState(
    String(initialProfile.expected_graduation_year ?? new Date().getFullYear() + 3)
  );
  const [skillsText, setSkillsText] = React.useState(
    (initialProfile.skills ?? []).join(", ")
  );
  const [interestsText, setInterestsText] = React.useState(
    (initialProfile.interests ?? []).join(", ")
  );
  const [careerGoals, setCareerGoals] = React.useState(initialProfile.career_goals ?? "");

  function mapZodIssues(issues: { path: (string | number)[]; message: string }[]) {
    const map: Record<string, string> = {};
    for (const issue of issues) {
      const k = String(issue.path[0] ?? "form");
      if (!map[k]) map[k] = issue.message;
    }
    setFieldErrors(map);
  }

  async function persistPatch(payload: Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        verified?: boolean;
        profile?: StudentProfile;
      };
      if (!res.ok || json.verified !== true || !json.profile) {
        setError(
          json.error ??
            "Could not verify that your progress was saved to Supabase. Please try again."
        );
        return false;
      }
      return true;
    } catch {
      setError("Network error while saving your profile. Please check your connection.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleNext() {
    setError(null);
    setFieldErrors({});

    if (step === 1) {
      const parsed = personalStepSchema.safeParse({
        full_name: fullName,
        phone,
        profile_image: initialProfile.profile_image,
      });
      if (!parsed.success) {
        mapZodIssues(parsed.error.issues);
        return;
      }
      const ok = await persistPatch(parsed.data);
      if (ok) {
        setSuccess("Personal information saved to Supabase.");
        setStep(2);
      }
      return;
    }

    if (step === 2) {
      const parsed = academicStepSchema.safeParse({
        college_name: collegeName,
        course_name: courseName,
        degree_type: degreeType,
        department,
        course_duration_years: courseDuration,
      });
      if (!parsed.success) {
        mapZodIssues(parsed.error.issues);
        return;
      }
      const ok = await persistPatch(parsed.data);
      if (ok) {
        if (Number(currentYear) > parsed.data.course_duration_years) {
          setCurrentYear(String(parsed.data.course_duration_years));
        }
        setSuccess("Academic information saved to Supabase.");
        setStep(3);
      }
      return;
    }

    if (step === 3) {
      const parsed = progressStepSchema.safeParse({
        current_academic_year: currentYear,
        expected_graduation_year: graduationYear,
      });
      if (!parsed.success) {
        mapZodIssues(parsed.error.issues);
        return;
      }
      if (parsed.data.current_academic_year > Number(courseDuration)) {
        setFieldErrors({
          current_academic_year: `Cannot exceed your ${courseDuration}-year course duration.`,
        });
        return;
      }
      const ok = await persistPatch(parsed.data);
      if (ok) {
        setSuccess("Academic progress saved to Supabase.");
        setStep(4);
      }
      return;
    }

    if (step === 4) {
      const parsed = developmentStepSchema.safeParse({
        skills: parseCommaList(skillsText),
        interests: parseCommaList(interestsText),
        career_goals: careerGoals,
      });
      if (!parsed.success) {
        mapZodIssues(parsed.error.issues);
        return;
      }
      const ok = await persistPatch({
        ...parsed.data,
        onboarding_completed: true,
      });
      if (ok) {
        setSuccess("Onboarding complete and verified in Supabase. Opening dashboard...");
        router.push("/dashboard");
        router.refresh();
      }
    }
  }

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between mb-8">
          <BrandLogo />
          <span className="text-xs font-medium text-ink-muted">
            Step {step} of {STEPS.length}
          </span>
        </header>

        <div className="mb-7">
          <h1 className="font-display text-3xl sm:text-[34px] font-medium text-ink tracking-[-0.02em]">
            Set up your student profile
          </h1>
          <p className="mt-1.5 text-[14.5px] text-ink-muted">
            Each step saves directly to your private Supabase profile so you never
            lose progress. You can update everything later.
          </p>
        </div>

        {/* Step progress indicator */}
        <ol className="mb-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {STEPS.map((item) => {
            const Icon = item.icon;
            const active = item.id === step;
            const done = item.id < step;
            return (
              <li
                key={item.id}
                className={cn(
                  "flex items-center gap-2.5 rounded-[var(--radius-md)] border px-3 py-2.5 transition-colors",
                  active
                    ? "bg-surface-elevated border-emerald shadow-xs"
                    : done
                    ? "bg-emerald-soft/70 border-emerald-border"
                    : "bg-canvas-subtle/60 border-border"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    active
                      ? "bg-emerald text-surface-elevated"
                      : done
                      ? "bg-emerald/15 text-emerald"
                      : "bg-surface text-ink-subtle border border-border"
                  )}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-xs font-semibold truncate",
                      active || done ? "text-ink" : "text-ink-muted"
                    )}
                  >
                    {item.title}
                  </p>
                  <p className="text-[11px] text-ink-subtle truncate hidden sm:block">
                    {item.desc}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        <Card className="shadow-sm">
          <CardContent className="p-6 sm:p-8 space-y-5">
            {error && <Alert variant="danger">{error}</Alert>}
            {success && !error && <Alert variant="success">{success}</Alert>}

            {step === 1 && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-medium text-ink">
                  Personal information
                </h2>
                <Input
                  label="Full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  error={fieldErrors.full_name}
                  placeholder="Your full legal or preferred name"
                  required
                />
                <Input
                  label="Phone number (optional)"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  error={fieldErrors.phone}
                  placeholder="+91 98765 43210"
                  hint="Stored privately in your profile and never shared publicly."
                />
                <div className="rounded-[var(--radius-md)] border border-border-subtle bg-canvas-subtle/60 px-4 py-3 text-xs text-ink-muted">
                  Profile images can be added anytime under{" "}
                  <span className="font-semibold text-ink">My Profile &amp; Settings</span>{" "}
                  using private encrypted storage.
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-medium text-ink">
                  Academic information
                </h2>
                <Input
                  label="College or university"
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  error={fieldErrors.college_name}
                  placeholder="e.g. National Institute of Technology"
                  required
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Degree type"
                    value={degreeType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDegreeType(val);
                      const preset = DEGREE_TYPE_OPTIONS.find((d) => d.value === val);
                      if (preset) setCourseDuration(String(preset.typicalDuration));
                    }}
                    error={fieldErrors.degree_type}
                  >
                    {DEGREE_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                  <Select
                    label="Course duration (years)"
                    value={courseDuration}
                    onChange={(e) => setCourseDuration(e.target.value)}
                    error={fieldErrors.course_duration_years}
                    hint="Used accurately for Higher Education eligibility."
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((yr) => (
                      <option key={yr} value={String(yr)}>
                        {yr} {yr === 1 ? "year" : "years"}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Course / Programme"
                    value={courseName}
                    onChange={(e) => setCourseName(e.target.value)}
                    error={fieldErrors.course_name}
                    placeholder="e.g. B.Tech Computer Science"
                    required
                  />
                  <Input
                    label="Department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    error={fieldErrors.department}
                    placeholder="e.g. Computer Science & Engineering"
                    required
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-medium text-ink">
                  Academic progress
                </h2>
                <p className="text-sm text-ink-muted">
                  Confirm where you currently stand in your{" "}
                  <strong className="text-ink">{courseDuration}-year</strong>{" "}
                  programme.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Current academic year"
                    value={currentYear}
                    onChange={(e) => setCurrentYear(e.target.value)}
                    error={fieldErrors.current_academic_year}
                  >
                    {Array.from(
                      { length: Math.max(1, Number(courseDuration) || 4) },
                      (_, i) => i + 1
                    ).map((yr) => (
                      <option key={yr} value={String(yr)}>
                        Year {yr}
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="Expected graduation year"
                    type="number"
                    min={2000}
                    max={2100}
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    error={fieldErrors.expected_graduation_year}
                    placeholder="e.g. 2028"
                  />
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <h2 className="font-display text-xl font-medium text-ink">
                  Personal development
                </h2>
                <Input
                  label="Skills (comma-separated)"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  error={fieldErrors.skills}
                  placeholder="e.g. Python, TypeScript, Technical Writing, Research"
                  hint="Add technical or soft skills you want to build on."
                />
                <Input
                  label="Interests (comma-separated)"
                  value={interestsText}
                  onChange={(e) => setInterestsText(e.target.value)}
                  error={fieldErrors.interests}
                  placeholder="e.g. Machine Learning, Public Policy, Product Design"
                />
                <Textarea
                  label="Career goals"
                  value={careerGoals}
                  onChange={(e) => setCareerGoals(e.target.value)}
                  error={fieldErrors.career_goals}
                  placeholder="Briefly describe the roles, research areas, or higher education goals you are working towards."
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border-subtle">
              <Button
                variant="outline"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                disabled={step === 1 || saving}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button onClick={() => void handleNext()} loading={saving}>
                {step === 4 ? "Complete onboarding" : "Save & continue"}
                {step < 4 ? <ArrowRight className="h-4 w-4" /> : <Check className="h-4 w-4" />}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
