import type { ProfileCompletion, StudentProfile } from "@/types/database";

const COMPLETION_FIELDS: {
  key: keyof StudentProfile;
  label: string;
  isComplete: (profile: StudentProfile) => boolean;
}[] = [
  { key: "full_name", label: "Full name", isComplete: (p) => Boolean(p.full_name?.trim()) },
  { key: "phone", label: "Phone number", isComplete: (p) => Boolean(p.phone?.trim()) },
  { key: "college_name", label: "College / University", isComplete: (p) => Boolean(p.college_name?.trim()) },
  { key: "course_name", label: "Course name", isComplete: (p) => Boolean(p.course_name?.trim()) },
  { key: "degree_type", label: "Degree type", isComplete: (p) => Boolean(p.degree_type?.trim()) },
  { key: "department", label: "Department", isComplete: (p) => Boolean(p.department?.trim()) },
  {
    key: "course_duration_years",
    label: "Course duration",
    isComplete: (p) => typeof p.course_duration_years === "number" && p.course_duration_years >= 1,
  },
  {
    key: "current_academic_year",
    label: "Current academic year",
    isComplete: (p) => typeof p.current_academic_year === "number" && p.current_academic_year >= 1,
  },
  {
    key: "expected_graduation_year",
    label: "Expected graduation year",
    isComplete: (p) => typeof p.expected_graduation_year === "number" && p.expected_graduation_year >= 2000,
  },
  { key: "skills", label: "Skills", isComplete: (p) => Array.isArray(p.skills) && p.skills.length > 0 },
  { key: "interests", label: "Interests", isComplete: (p) => Array.isArray(p.interests) && p.interests.length > 0 },
  { key: "career_goals", label: "Career goals", isComplete: (p) => Boolean(p.career_goals?.trim()) },
];

export function computeProfileCompletion(profile: StudentProfile | null): ProfileCompletion {
  if (!profile) {
    return {
      percentage: 0,
      completedCount: 0,
      totalCount: COMPLETION_FIELDS.length,
      missingFields: COMPLETION_FIELDS.map(({ key, label }) => ({ key, label })),
    };
  }

  let completedCount = 0;
  const missingFields: { key: keyof StudentProfile; label: string }[] = [];

  for (const field of COMPLETION_FIELDS) {
    if (field.isComplete(profile)) {
      completedCount += 1;
    } else {
      missingFields.push({ key: field.key, label: field.label });
    }
  }

  const totalCount = COMPLETION_FIELDS.length;
  const percentage = Math.round((completedCount / totalCount) * 100);

  return {
    percentage,
    completedCount,
    totalCount,
    missingFields,
  };
}
