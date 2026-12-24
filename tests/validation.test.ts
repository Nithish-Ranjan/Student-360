import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluatePasswordStrength,
  loginSchema,
  registerSchema,
} from "../src/features/auth/validation.ts";
import {
  profileUpdateSchema,
  taskCreateSchema,
} from "../src/features/profile/validation.ts";
import { computeProfileCompletion } from "../src/features/profile/completion.ts";
import type { StudentProfile } from "../src/types/database.ts";

describe("Authentication validation", () => {
  it("accepts a valid login payload", () => {
    const res = loginSchema.safeParse({
      email: "student@university.edu",
      password: "Password123",
    });
    assert.equal(res.success, true);
  });

  it("rejects mismatched registration passwords and missing terms consent", () => {
    const res = registerSchema.safeParse({
      fullName: "Aarav Nair",
      email: "aarav@university.edu",
      password: "Password1",
      confirmPassword: "Password2",
      acceptTerms: false,
    });
    assert.equal(res.success, false);
  });

  it("scores password strength accurately", () => {
    assert.equal(evaluatePasswordStrength("").score, 0);
    assert.equal(evaluatePasswordStrength("short").score, 0);
    assert.ok(evaluatePasswordStrength("Str0ng!Pass12").score >= 4);
  });
});

describe("Profile & Task validation", () => {
  it("rejects current_academic_year exceeding course_duration_years", () => {
    const res = profileUpdateSchema.safeParse({
      course_duration_years: 3,
      current_academic_year: 4,
    });
    assert.equal(res.success, false);
  });

  it("accepts valid task creation payloads with YYYY-MM-DD due date", () => {
    const res = taskCreateSchema.safeParse({
      title: "Submit scholarship draft",
      due_date: "2027-01-15",
      client_request_id: "req-abc-123",
    });
    assert.equal(res.success, true);
  });

  it("computes honest profile completion percentage", () => {
    const profile: StudentProfile = {
      id: "00000000-0000-0000-0000-000000000001",
      full_name: "Aarav Nair",
      email: "aarav@university.edu",
      profile_image: null,
      phone: null,
      college_name: "MIT Manipal",
      course_name: "B.Tech CSE",
      degree_type: "Bachelor's (B.Tech / B.E.)",
      department: "Computer Science",
      course_duration_years: 4,
      current_academic_year: 2,
      expected_graduation_year: 2028,
      skills: [],
      interests: [],
      career_goals: null,
      onboarding_completed: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const result = computeProfileCompletion(profile);
    assert.equal(result.completedCount, 8);
    assert.equal(result.totalCount, 12);
    assert.equal(result.percentage, 67);
  });
});
