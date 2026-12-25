import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  encryptSecret,
  decryptSecret,
  createSignedOAuthState,
  verifySignedOAuthState,
} from "../src/lib/security/crypto.ts";
import {
  jobMatchRequestSchema,
  portfolioUpdateSchema,
  projectCreateSchema,
  resumeCreateSchema,
  scheduleCreateSchema,
  focusSessionCreateSchema,
  learningResourceCreateSchema,
} from "../src/features/phase2/validation.ts";
import {
  buildInitialResumeContent,
  resumeContentToPlainText,
} from "../src/features/career/resume-helpers.ts";
import fs from "node:fs";
import path from "node:path";
import { JARVIS_ACTION_NAMES } from "../src/types/jarvis.ts";

describe("Phase 2 security & crypto helpers", () => {
  it("encrypts and decrypts OAuth tokens with AES-256-GCM round-trip", () => {
    process.env.GITHUB_TOKEN_ENCRYPTION_KEY = "test-secret-encryption-key-32bytes!";
    const sample = "gho_example_oauth_token_value_123456";
    const cipher = encryptSecret(sample);
    assert.notEqual(cipher, sample);
    assert.equal(cipher.split(".").length, 3);
    assert.equal(decryptSecret(cipher), sample);
  });

  it("signs and verifies GitHub OAuth CSRF state and rejects tampering", () => {
    process.env.GITHUB_CLIENT_SECRET = "test-github-oauth-secret-value";
    const uid = "11111111-1111-1111-1111-111111111111";
    const state = createSignedOAuthState(uid);
    assert.equal(verifySignedOAuthState(state, uid), true);
    assert.equal(verifySignedOAuthState(state, "22222222-2222-2222-2222-222222222222"), false);
    assert.equal(verifySignedOAuthState(`${state}x`, uid), false);
  });
});

describe("Phase 2 validation schemas", () => {
  it("validates resumes and converts content to grounded plain text", () => {
    const content = buildInitialResumeContent({
      id: "00000000-0000-0000-0000-000000000001",
      full_name: "Priya Rao",
      email: "priya@university.edu",
      profile_image: null,
      phone: null,
      college_name: "NITK Surathkal",
      course_name: "B.Tech CSE",
      degree_type: "Bachelor's (B.Tech / B.E.)",
      department: "CSE",
      course_duration_years: 4,
      current_academic_year: 3,
      expected_graduation_year: 2027,
      skills: ["TypeScript", "SQL"],
      interests: ["Systems"],
      career_goals: "Build reliable backend software.",
      onboarding_completed: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    const parsed = resumeCreateSchema.safeParse({
      title: "SWE Intern Resume",
      template: "modern_minimal",
      content,
    });
    assert.equal(parsed.success, true);
    const text = resumeContentToPlainText(content);
    assert.ok(text.includes("Priya Rao"));
    assert.ok(text.includes("NITK Surathkal"));
    assert.ok(text.includes("TypeScript, SQL"));
  });

  it("rejects short job descriptions and non-http learning URLs", () => {
    assert.equal(jobMatchRequestSchema.safeParse({ job_description: "too short" }).success, false);
    assert.equal(
      learningResourceCreateSchema.safeParse({
        title: "Bad Link",
        provider: "Test",
        external_url: "javascript:alert(1)",
      }).success,
      false
    );
  });

  it("enforces project dates, portfolio slugs, schedule ranges, and focus duration", () => {
    assert.equal(
      projectCreateSchema.safeParse({
        title: "Bad Dates",
        start_date: "2026-08-01",
        end_date: "2026-07-01",
      }).success,
      false
    );
    assert.equal(portfolioUpdateSchema.safeParse({ slug: "valid-slug-123" }).success, true);
    assert.equal(portfolioUpdateSchema.safeParse({ slug: "INVALID SLUG!" }).success, false);
    assert.equal(
      scheduleCreateSchema.safeParse({
        title: "Bad slot",
        entry_date: "2026-12-26",
        start_time: "14:00",
        end_time: "13:00",
      }).success,
      false
    );
    assert.equal(
      focusSessionCreateSchema.safeParse({
        title: "Deep work",
        planned_minutes: 25,
        actual_seconds: 0,
        started_at: new Date().toISOString(),
      }).success,
      false
    );
  });
});

describe("JARVIS Phase 2 action registry", () => {
  it("registers every declared action name with strict confirmation gates for mutations", () => {
    const src = fs.readFileSync(
      path.resolve("src/lib/jarvis/action-registry.ts"),
      "utf8"
    );
    for (const name of JARVIS_ACTION_NAMES) {
      assert.ok(
        src.includes(`${name}:`),
        `Missing registry entry for ${name}`
      );
    }

    const mutating = [
      "update_profile",
      "create_task",
      "add_learning_resource",
      "create_project",
      "update_portfolio",
    ] as const;
    for (const name of mutating) {
      const idx = src.indexOf(`name: "${name}"`);
      assert.ok(idx !== -1, `Missing action metadata for ${name}`);
      const slice = src.slice(idx, idx + 450);
      assert.ok(
        slice.includes("requiresConfirmation: true"),
        `${name} must require confirmation`
      );
    }
  });
});
