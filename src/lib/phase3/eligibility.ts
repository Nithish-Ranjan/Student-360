import type { StudentProfile } from "../../types/database.ts";
import type {
  HigherEdEligibility,
  OpportunityRelevance,
  ScholarshipEligibilityEvaluation,
} from "../../types/phase3.ts";

/**
 * Deterministic, server-side Higher Education final-year access gate.
 * Supports ANY valid course duration (2, 3, 4, 5, 6, 8 years — never hardcoded to 3 or 4).
 * Incomplete or inconsistent timelines strictly remain LOCKED.
 */
export function checkHigherEducationEligibility(
  profile: Pick<
    StudentProfile,
    | "current_academic_year"
    | "course_duration_years"
    | "expected_graduation_year"
    | "degree_type"
  > | null
): HigherEdEligibility {
  const year = profile?.current_academic_year ?? null;
  const duration = profile?.course_duration_years ?? null;
  const grad = profile?.expected_graduation_year ?? null;
  const degree = profile?.degree_type ?? null;
  const unlockRequirement =
    "Higher Education unlocks automatically once your verified academic profile confirms you are in your final academic year (Current Academic Year equals Course Duration Years).";

  if (!profile) {
    return {
      unlocked: false,
      currentAcademicYear: null,
      courseDurationYears: null,
      expectedGraduationYear: null,
      degreeType: null,
      reason: "Your academic profile could not be verified. Complete your profile to check eligibility.",
      unlockRequirement,
    };
  }

  if (duration === null || year === null) {
    return {
      unlocked: false,
      currentAcademicYear: year,
      courseDurationYears: duration,
      expectedGraduationYear: grad,
      degreeType: degree,
      reason:
        "Your academic timeline is incomplete (missing current academic year or total course duration). Update your profile to verify eligibility.",
      unlockRequirement,
    };
  }

  if (!Number.isInteger(duration) || duration < 1 || duration > 8) {
    return {
      unlocked: false,
      currentAcademicYear: year,
      courseDurationYears: duration,
      expectedGraduationYear: grad,
      degreeType: degree,
      reason:
        "Your course duration value appears inconsistent. Please update it in My Profile (1–8 years).",
      unlockRequirement,
    };
  }

  if (!Number.isInteger(year) || year < 1 || year > duration) {
    return {
      unlocked: false,
      currentAcademicYear: year,
      courseDurationYears: duration,
      expectedGraduationYear: grad,
      degreeType: degree,
      reason: `Your current academic year (${year}) is inconsistent with your ${duration}-year course duration. Please correct your profile.`,
      unlockRequirement,
    };
  }

  if (year < duration) {
    return {
      unlocked: false,
      currentAcademicYear: year,
      courseDurationYears: duration,
      expectedGraduationYear: grad,
      degreeType: degree,
      reason: `You are currently in Year ${year} of your ${duration}-year programme. Higher Education planning opens automatically when you enter Year ${duration}.`,
      unlockRequirement,
    };
  }

  return {
    unlocked: true,
    currentAcademicYear: year,
    courseDurationYears: duration,
    expectedGraduationYear: grad,
    degreeType: degree,
    reason: `Unlocked: Verified final-year student (Year ${year} of ${duration}).`,
    unlockRequirement,
  };
}

/**
 * Deterministic Scholarship Eligibility Engine.
 * Uses strictly verified student profile facts — never guarantees approval
 * and never invents income/category status the student has not provided.
 */
export function evaluateScholarshipEligibility(
  profile: Pick<
    StudentProfile,
    | "degree_type"
    | "course_name"
    | "department"
    | "current_academic_year"
    | "course_duration_years"
    | "college_name"
  >,
  scholarship: {
    study_level: "ug" | "pg" | "doctoral" | "diploma" | "all";
    eligible_degrees: string[];
    eligible_departments: string[];
    eligible_years: number[];
    requires_income_check: boolean;
    requires_category_check: boolean;
    min_gpa_percent: number | null;
  },
  suppliedGpaPercent?: number | null
): ScholarshipEligibilityEvaluation {
  const reasons: string[] = [];
  const missingInfo: string[] = [];
  let hardMismatch = false;
  let needsVerification = false;

  const deg = (profile.degree_type ?? "").toLowerCase();
  const isDiploma = deg.includes("diploma");
  const isUg = deg.includes("bachelor") || deg.includes("integrated");
  const isPg = deg.includes("master") || deg.includes("integrated");
  const isDoc = deg.includes("doctoral") || deg.includes("ph.d");

  if (!profile.degree_type) {
    missingInfo.push("Degree type is missing in your profile.");
  } else if (scholarship.study_level !== "all") {
    const levelMatch =
      (scholarship.study_level === "diploma" && isDiploma) ||
      (scholarship.study_level === "ug" && isUg) ||
      (scholarship.study_level === "pg" && isPg) ||
      (scholarship.study_level === "doctoral" && isDoc);
    if (levelMatch) {
      reasons.push(`Matches study level (${scholarship.study_level.toUpperCase()}).`);
    } else {
      hardMismatch = true;
      reasons.push(`Intended for ${scholarship.study_level.toUpperCase()} students; your profile lists ${profile.degree_type}.`);
    }
  }

  if (scholarship.eligible_degrees.length > 0 && profile.degree_type) {
    const degOk = scholarship.eligible_degrees.some(
      (d) =>
        d.toLowerCase() === profile.degree_type!.toLowerCase() ||
        profile.degree_type!.toLowerCase().includes(d.toLowerCase()) ||
        d.toLowerCase().includes(profile.degree_type!.toLowerCase())
    );
    if (degOk) {
      reasons.push(`Your degree (${profile.degree_type}) is listed among eligible degrees.`);
    } else {
      hardMismatch = true;
      reasons.push(`Eligible degrees do not include ${profile.degree_type}.`);
    }
  }

  if (scholarship.eligible_departments.length > 0) {
    if (!profile.department) {
      missingInfo.push("Department is not set in your profile.");
    } else {
      const deptOk = scholarship.eligible_departments.some((d) =>
        profile.department!.toLowerCase().includes(d.toLowerCase())
      );
      if (deptOk) reasons.push(`Department (${profile.department}) matches listed criteria.`);
      else {
        hardMismatch = true;
        reasons.push(`Department (${profile.department}) is outside listed eligible departments.`);
      }
    }
  }

  if (scholarship.eligible_years.length > 0) {
    if (profile.current_academic_year === null) {
      missingInfo.push("Current academic year is missing in your profile.");
    } else if (scholarship.eligible_years.includes(profile.current_academic_year)) {
      reasons.push(`Academic year (${profile.current_academic_year}) matches eligible years.`);
    } else {
      hardMismatch = true;
      reasons.push(`Requires academic year ${scholarship.eligible_years.join(", ")}; profile shows Year ${profile.current_academic_year}.`);
    }
  }

  if (scholarship.min_gpa_percent !== null) {
    if (suppliedGpaPercent === null || suppliedGpaPercent === undefined) {
      missingInfo.push(`Academic score check required (minimum ${scholarship.min_gpa_percent}%).`);
      needsVerification = true;
    } else if (suppliedGpaPercent >= scholarship.min_gpa_percent) {
      reasons.push(`Supplied academic score (${suppliedGpaPercent}%) meets minimum (${scholarship.min_gpa_percent}%).`);
    } else {
      hardMismatch = true;
      reasons.push(`Supplied academic score (${suppliedGpaPercent}%) is below minimum (${scholarship.min_gpa_percent}%).`);
    }
  }

  if (scholarship.requires_income_check) {
    missingInfo.push("Family income limit must be verified against official guidelines.");
    needsVerification = true;
  }
  if (scholarship.requires_category_check) {
    missingInfo.push("Category / domicile / special eligibility must be verified on the official portal.");
    needsVerification = true;
  }

  if (hardMismatch) {
    return { status: "not_eligible", reasons, missingInfo };
  }

  if (!profile.degree_type && scholarship.eligible_degrees.length > 0) {
    return { status: "unknown", reasons, missingInfo };
  }

  if (needsVerification || missingInfo.length > 0) {
    return { status: "potentially_eligible", reasons, missingInfo };
  }

  if (reasons.length === 0) {
    return {
      status: "unknown",
      reasons: ["General portal directory entry—confirm exact eligibility rules on the official site."],
      missingInfo,
    };
  }

  return {
    status: "eligible",
    reasons: [
      ...reasons,
      "Meets listed profile criteria only; final approval is decided solely by the provider.",
    ],
    missingInfo,
  };
}

/**
 * Transparent Opportunity relevance indicator (deterministic, 0 Gemini tokens).
 * Never claims a verified match merely from keyword overlap.
 */
export function computeOpportunityRelevance(
  studentSkillPool: string[],
  opportunitySkills: string[],
  studentInterests: string[],
  opportunityText: string
): OpportunityRelevance {
  const poolLower = new Set(studentSkillPool.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const interestsLower = studentInterests.map((i) => i.trim().toLowerCase()).filter(Boolean);

  if (opportunitySkills.length === 0) {
    const interestHits = interestsLower.filter((i) =>
      opportunityText.toLowerCase().includes(i)
    );
    return {
      label: interestHits.length > 0 ? "partial_alignment" : "insufficient_requirements",
      score: null,
      matchedSkills: interestHits,
      missingSkills: [],
      explanation:
        interestHits.length > 0
          ? `Broad portal entry aligned with interest keyword(s): ${interestHits.join(", ")}. Review exact listing requirements on the official site.`
          : "No structured skill requirements listed on this portal entry—review official eligibility directly.",
    };
  }

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const req of opportunitySkills) {
    if (poolLower.has(req.toLowerCase())) matchedSkills.push(req);
    else missingSkills.push(req);
  }

  const score = Math.round((matchedSkills.length / opportunitySkills.length) * 100);
  const label: OpportunityRelevance["label"] =
    score >= 70 ? "strong_alignment" : score > 0 ? "partial_alignment" : "explore";

  return {
    label,
    score,
    matchedSkills,
    missingSkills,
    explanation: `Listed skill overlap: ${matchedSkills.length}/${opportunitySkills.length} (${score}%). This is an indicative overlap—not a verified selection guarantee.`,
  };
}
