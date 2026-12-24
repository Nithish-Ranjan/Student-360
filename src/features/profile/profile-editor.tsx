"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { DEGREE_TYPE_OPTIONS, type StudentProfile } from "@/types/database";
import { profileUpdateSchema } from "@/features/profile/validation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { parseCommaList } from "@/utils/cn";

export function ProfileEditor({ initialProfile }: { initialProfile: StudentProfile }) {
  const router = useRouter();
  const [fullName, setFullName] = React.useState(initialProfile.full_name ?? "");
  const [phone, setPhone] = React.useState(initialProfile.phone ?? "");
  const [collegeName, setCollegeName] = React.useState(initialProfile.college_name ?? "");
  const [courseName, setCourseName] = React.useState(initialProfile.course_name ?? "");
  const [degreeType, setDegreeType] = React.useState(initialProfile.degree_type ?? "");
  const [department, setDepartment] = React.useState(initialProfile.department ?? "");
  const [courseDuration, setCourseDuration] = React.useState(
    initialProfile.course_duration_years ? String(initialProfile.course_duration_years) : ""
  );
  const [currentYear, setCurrentYear] = React.useState(
    initialProfile.current_academic_year ? String(initialProfile.current_academic_year) : ""
  );
  const [graduationYear, setGraduationYear] = React.useState(
    initialProfile.expected_graduation_year ? String(initialProfile.expected_graduation_year) : ""
  );
  const [skillsText, setSkillsText] = React.useState((initialProfile.skills ?? []).join(", "));
  const [interestsText, setInterestsText] = React.useState(
    (initialProfile.interests ?? []).join(", ")
  );
  const [careerGoals, setCareerGoals] = React.useState(initialProfile.career_goals ?? "");

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  // Keep form fields synchronized when server data refreshes (e.g., after a JARVIS profile update).
  React.useEffect(() => {
    setFullName(initialProfile.full_name ?? "");
    setPhone(initialProfile.phone ?? "");
    setCollegeName(initialProfile.college_name ?? "");
    setCourseName(initialProfile.course_name ?? "");
    setDegreeType(initialProfile.degree_type ?? "");
    setDepartment(initialProfile.department ?? "");
    setCourseDuration(
      initialProfile.course_duration_years ? String(initialProfile.course_duration_years) : ""
    );
    setCurrentYear(
      initialProfile.current_academic_year ? String(initialProfile.current_academic_year) : ""
    );
    setGraduationYear(
      initialProfile.expected_graduation_year
        ? String(initialProfile.expected_graduation_year)
        : ""
    );
    setSkillsText((initialProfile.skills ?? []).join(", "));
    setInterestsText((initialProfile.interests ?? []).join(", "));
    setCareerGoals(initialProfile.career_goals ?? "");
  }, [initialProfile]);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setFieldErrors({});

    const payload = {
      full_name: fullName,
      phone,
      college_name: collegeName,
      course_name: courseName,
      degree_type: degreeType || null,
      department,
      course_duration_years: courseDuration ? Number(courseDuration) : null,
      current_academic_year: currentYear ? Number(currentYear) : null,
      expected_graduation_year: graduationYear ? Number(graduationYear) : null,
      skills: parseCommaList(skillsText),
      interests: parseCommaList(interestsText),
      career_goals: careerGoals,
    };

    const parsed = profileUpdateSchema.safeParse(payload);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      setError(parsed.error.issues[0]?.message ?? "Please review the highlighted fields.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        verified?: boolean;
        profile?: StudentProfile;
        message?: string;
      };
      if (!res.ok || json.verified !== true || !json.profile) {
        setError(
          json.error ??
            "Profile changes could not be verified in Supabase. Please try again."
        );
        return;
      }

      const saved = json.profile;
      setFullName(saved.full_name ?? "");
      setPhone(saved.phone ?? "");
      setCollegeName(saved.college_name ?? "");
      setCourseName(saved.course_name ?? "");
      setDegreeType(saved.degree_type ?? "");
      setDepartment(saved.department ?? "");
      setCourseDuration(
        saved.course_duration_years ? String(saved.course_duration_years) : ""
      );
      setCurrentYear(
        saved.current_academic_year ? String(saved.current_academic_year) : ""
      );
      setGraduationYear(
        saved.expected_graduation_year ? String(saved.expected_graduation_year) : ""
      );
      setSkillsText((saved.skills ?? []).join(", "));
      setInterestsText((saved.interests ?? []).join(", "));
      setCareerGoals(saved.career_goals ?? "");
      setSuccess(
        json.message ?? "Your profile changes have been saved and verified in Supabase."
      );
      router.refresh();
    } catch {
      setError("Network error while saving changes. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} noValidate className="space-y-5">
      {error && <Alert variant="danger">{error}</Alert>}
      {success && <Alert variant="success">{success}</Alert>}

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Personal information</CardTitle>
            <CardDescription>
              Private identity details linked to your authenticated account.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            error={fieldErrors.full_name}
            required
          />
          <Input
            label="Phone number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={fieldErrors.phone}
            placeholder="+91 98765 43210"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Academic information</CardTitle>
            <CardDescription>
              Used for degree-specific opportunities and Higher Education eligibility.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            label="College / University"
            value={collegeName}
            onChange={(e) => setCollegeName(e.target.value)}
            error={fieldErrors.college_name}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Course / Programme"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              error={fieldErrors.course_name}
            />
            <Select
              label="Degree type"
              value={degreeType}
              onChange={(e) => setDegreeType(e.target.value)}
              error={fieldErrors.degree_type}
            >
              <option value="">Select degree type</option>
              {DEGREE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              error={fieldErrors.department}
            />
            <Select
              label="Course duration (years)"
              value={courseDuration}
              onChange={(e) => setCourseDuration(e.target.value)}
              error={fieldErrors.course_duration_years}
            >
              <option value="">Not set</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr} {yr === 1 ? "year" : "years"}
                </option>
              ))}
            </Select>
            <Select
              label="Current academic year"
              value={currentYear}
              onChange={(e) => setCurrentYear(e.target.value)}
              error={fieldErrors.current_academic_year}
            >
              <option value="">Not set</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((yr) => (
                <option key={yr} value={String(yr)}>
                  Year {yr}
                </option>
              ))}
            </Select>
          </div>
          <div className="max-w-xs">
            <Input
              label="Expected graduation year"
              type="number"
              min={2000}
              max={2100}
              value={graduationYear}
              onChange={(e) => setGraduationYear(e.target.value)}
              error={fieldErrors.expected_graduation_year}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Skills, interests &amp; career goals</CardTitle>
            <CardDescription>
              Comma-separated skills and interests help personalize future modules.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            label="Skills"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            error={fieldErrors.skills}
            placeholder="Python, TypeScript, Data Analysis"
          />
          <Input
            label="Interests"
            value={interestsText}
            onChange={(e) => setInterestsText(e.target.value)}
            error={fieldErrors.interests}
            placeholder="AI Systems, Climate Policy, Design"
          />
          <Textarea
            label="Career goals"
            value={careerGoals}
            onChange={(e) => setCareerGoals(e.target.value)}
            error={fieldErrors.career_goals}
            placeholder="Describe where you aim to go after graduation."
          />
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" loading={saving}>
          <Save className="h-4 w-4" />
          Save profile changes
        </Button>
      </div>
    </form>
  );
}
