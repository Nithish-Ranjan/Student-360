import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checkHigherEducationEligibility,
  computeOpportunityRelevance,
  evaluateScholarshipEligibility,
} from "../src/lib/phase3/eligibility.ts";
import {
  checkResearchSearchThrottle,
  resetResearchCachesForTesting,
  searchResearchProviders,
} from "../src/lib/phase3/providers/research.ts";
import { matchFastPathCommand } from "../src/lib/jarvis/fast-path.ts";
import { getRecordProvenanceDisplay } from "../src/lib/phase3/provenance.ts";
import {
  compareAttestedProfile,
  computeVerificationSignature,
  verifyWebhookSignature,
} from "../src/lib/phase3/verification-provider.ts";
import {
  higherEdProgramCreateSchema,
  opportunityCreateSchema,
  researchSavePaperSchema,
  scholarshipCreateSchema,
} from "../src/lib/phase3/validation.ts";

describe("Phase 3: Higher Education Final-Year + Trusted Verification Gate", () => {
  it("locks non-final-year students across 2-, 3-, 4-, and 5-year degrees even if verified", () => {
    const ver = {
      academic_verification_status: "verified" as const,
      academic_verified_at: "2026-12-01T00:00:00Z",
      academic_verification_source: "institutional_sso",
    };
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 1, course_duration_years: 2, expected_graduation_year: 2027, degree_type: "Master's", ...ver }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 2, course_duration_years: 3, expected_graduation_year: 2027, degree_type: "B.Sc", ...ver }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 3, course_duration_years: 4, expected_graduation_year: 2027, degree_type: "B.Tech", ...ver }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 4, course_duration_years: 5, expected_graduation_year: 2027, degree_type: "Integrated", ...ver }).unlocked, false);
  });

  it("LOCKS self-reported final-year students who are unverified, pending, rejected, or require correction", () => {
    const base = { current_academic_year: 4, course_duration_years: 4, expected_graduation_year: 2027, degree_type: "B.Tech" };
    assert.equal(checkHigherEducationEligibility({ ...base, academic_verification_status: "unverified" }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ ...base, academic_verification_status: "pending" }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ ...base, academic_verification_status: "rejected" }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ ...base, academic_verification_status: "requires_correction" }).unlocked, false);
    // Even if status says verified without timestamp or source, remain LOCKED
    assert.equal(checkHigherEducationEligibility({ ...base, academic_verification_status: "verified", academic_verified_at: null, academic_verification_source: "sso" }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ ...base, academic_verification_status: "verified", academic_verified_at: "2026-12-01T00:00:00Z", academic_verification_source: null }).unlocked, false);
  });

  it("unlocks ONLY final-year students with complete trusted verification metadata", () => {
    const ver = {
      academic_verification_status: "verified" as const,
      academic_verified_at: "2026-12-01T00:00:00Z",
      academic_verification_source: "institutional_sso",
    };
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 2, course_duration_years: 2, expected_graduation_year: 2027, degree_type: "Master's", ...ver }).unlocked, true);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 3, course_duration_years: 3, expected_graduation_year: 2027, degree_type: "B.Sc", ...ver }).unlocked, true);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 4, course_duration_years: 4, expected_graduation_year: 2027, degree_type: "B.Tech", ...ver }).unlocked, true);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 5, course_duration_years: 5, expected_graduation_year: 2027, degree_type: "Integrated", ...ver }).unlocked, true);
  });

  it("locks incomplete or inconsistent academic timelines", () => {
    assert.equal(checkHigherEducationEligibility(null).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: null, course_duration_years: 4, expected_graduation_year: 2027, degree_type: "B.Tech" }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 5, course_duration_years: 4, expected_graduation_year: 2027, degree_type: "B.Tech" }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 0, course_duration_years: 4, expected_graduation_year: 2027, degree_type: "B.Tech" }).unlocked, false);
  });
});

describe("Phase 3: Scholarship Eligibility & Opportunity Relevance Engines", () => {
  it("classifies eligible, potentially_eligible, not_eligible, and unknown scholarships accurately", () => {
    const ugProfile = {
      degree_type: "Bachelor's (B.Tech / B.E.)",
      course_name: "Computer Science",
      department: "CSE",
      current_academic_year: 3,
      course_duration_years: 4,
      college_name: "NIT",
    };

    assert.equal(
      evaluateScholarshipEligibility(ugProfile, {
        study_level: "ug",
        eligible_degrees: ["Bachelor's (B.Tech / B.E.)"],
        eligible_departments: ["CSE"],
        eligible_years: [3, 4],
        requires_income_check: false,
        requires_category_check: false,
        min_gpa_percent: null,
      }).status,
      "eligible"
    );

    assert.equal(
      evaluateScholarshipEligibility(ugProfile, {
        study_level: "ug",
        eligible_degrees: [],
        eligible_departments: [],
        eligible_years: [],
        requires_income_check: true,
        requires_category_check: false,
        min_gpa_percent: 75,
      }).status,
      "potentially_eligible"
    );

    assert.equal(
      evaluateScholarshipEligibility(ugProfile, {
        study_level: "doctoral",
        eligible_degrees: ["Doctoral (Ph.D.)"],
        eligible_departments: [],
        eligible_years: [],
        requires_income_check: false,
        requires_category_check: false,
        min_gpa_percent: null,
      }).status,
      "not_eligible"
    );

    assert.equal(
      evaluateScholarshipEligibility(ugProfile, {
        study_level: "all",
        eligible_degrees: [],
        eligible_departments: [],
        eligible_years: [],
        requires_income_check: false,
        requires_category_check: false,
        min_gpa_percent: null,
      }).status,
      "unknown"
    );
  });

  it("computes transparent skill overlap without overclaiming matches", () => {
    const rel = computeOpportunityRelevance(
      ["Python", "TypeScript", "Git"],
      ["Python", "Git", "Docker"],
      ["Machine Learning"],
      "Open Source Fellowship"
    );
    assert.equal(rel.score, 67);
    assert.deepEqual(rel.matchedSkills, ["Python", "Git"]);
    assert.deepEqual(rel.missingSkills, ["Docker"]);
    assert.match(rel.explanation, /not a verified selection guarantee/i);

    const broad = computeOpportunityRelevance(["Python"], [], ["AI"], "National Jobs Portal");
    assert.equal(broad.score, null);
    assert.equal(broad.label, "insufficient_requirements");
  });
});

describe("Phase 3: Research Provider Caching, Dedup, Throttling & Honest Failures", () => {
  it("caches repeat searches, deduplicates concurrent calls, and returns honest empty results on outage", async () => {
    resetResearchCachesForTesting();
    let calls = 0;
    const okFetch = (async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 30));
      return new Response(
        JSON.stringify({
          results: [
            {
              id: "https://openalex.org/W123",
              title: "Cached Test Paper",
              doi: "https://doi.org/10.1234/test",
              publication_date: "2025-01-10",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;

    const [a, b] = await Promise.all([
      searchResearchProviders("graph neural networks", ["openalex"], { customFetch: okFetch }),
      searchResearchProviders("graph neural networks", ["openalex"], { customFetch: okFetch }),
    ]);
    assert.equal(calls, 1, "Concurrent identical queries must share one upstream request");
    assert.equal(a.deduplicated || b.deduplicated, true);

    const c = await searchResearchProviders("graph neural networks", ["openalex"], { customFetch: okFetch });
    assert.equal(calls, 1, "Repeat query within TTL must hit cache without calling provider");
    assert.equal(c.cached, true);
    assert.equal(c.papers.length, 1);

    // Outage returns honest empty list and provider error (never fabricated papers!)
    const failFetch = (async () => new Response("rate limited", { status: 429 })) as typeof fetch;
    const failed = await searchResearchProviders("unique failing query", ["openalex"], {
      customFetch: failFetch,
      skipCache: true,
    });
    assert.equal(failed.papers.length, 0);
    assert.equal(failed.providerStatuses[0]?.ok, false);
    assert.match(failed.providerStatuses[0]?.error ?? "", /429/);
  });

  it("enforces per-user scholarly search throttling", () => {
    resetResearchCachesForTesting();
    for (let i = 0; i < 10; i++) {
      assert.equal(checkResearchSearchThrottle("user-a").allowed, true);
    }
    const blocked = checkResearchSearchThrottle("user-a");
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);
    // Different user is unaffected
    assert.equal(checkResearchSearchThrottle("user-b").allowed, true);
  });
});

describe("Phase 3: JARVIS Commands & Validation Schemas", () => {
  it("routes all Phase 3 voice commands locally without Gemini", () => {
    assert.equal(matchFastPathCommand("JARVIS, find scholarships for me.")?.action, "navigate_scholarships");
    assert.equal(matchFastPathCommand("Show scholarships I'm eligible for.")?.action, "get_eligible_scholarships");
    assert.equal(matchFastPathCommand("Find internships matching my skills.")?.action, "find_matching_opportunities");
    assert.equal(matchFastPathCommand("Show upcoming hackathons.")?.parameters?.opportunity_type, "hackathon");
    assert.equal(matchFastPathCommand("Open my saved opportunities.")?.parameters?.tab, "saved");
    assert.equal(matchFastPathCommand("Find research papers about machine learning.")?.action, "search_research_papers");
    assert.equal(matchFastPathCommand("Find research papers about machine learning.")?.parameters?.query, "machine learning");
    assert.equal(matchFastPathCommand("Open my research workspace.")?.action, "navigate_research");
    assert.equal(matchFastPathCommand("Open Higher Education.")?.action, "open_higher_education");
    assert.equal(matchFastPathCommand("Show my university application deadlines.")?.action, "get_higher_ed_deadlines");
  });

  it("rejects non-http URLs across Phase 3 schemas", () => {
    assert.equal(scholarshipCreateSchema.safeParse({ name: "Test", provider: "Org", description: "Valid description here", official_url: "javascript:alert(1)" }).success, false);
    assert.equal(opportunityCreateSchema.safeParse({ title: "Intern", organization: "Org", opportunity_type: "internship", description: "Valid description here", official_url: "ftp://bad.url" }).success, false);
    assert.equal(researchSavePaperSchema.safeParse({ source_provider: "openalex", external_id: "W1", title: "Paper Title", source_url: "data:text/html,hi" }).success, false);
    assert.equal(higherEdProgramCreateSchema.safeParse({ entry_type: "entrance_exam", name: "GATE", institution: "IIT", description: "Valid description here", official_url: "https://gate.iisc.ac.in/" }).success, true);
  });
});

describe("Phase 3: Institutional Verification Webhook & Data Provenance Labels", () => {
  it("verifies HMAC-SHA256 webhook signatures, blocks tampering, and rejects stale timestamps", () => {
    const secret = "test-webhook-secret-minimum-32-characters-long";
    const body = JSON.stringify({ user_id: "00000000-0000-0000-0000-000000000001", decision: "verified" });
    const nowTs = String(Math.floor(Date.now() / 1000));
    const sig = computeVerificationSignature(body, nowTs, secret);

    assert.equal(verifyWebhookSignature({ rawBody: body, timestampHeader: nowTs, signatureHeader: `sha256=${sig}`, secret }).ok, true);
    assert.equal(verifyWebhookSignature({ rawBody: body + " ", timestampHeader: nowTs, signatureHeader: sig, secret }).ok, false);

    const oldTs = String(Math.floor(Date.now() / 1000) - 600);
    const oldSig = computeVerificationSignature(body, oldTs, secret);
    assert.equal(verifyWebhookSignature({ rawBody: body, timestampHeader: oldTs, signatureHeader: oldSig, secret }).ok, false);
  });

  it("refuses approval when institutional attestation does not match student profile", () => {
    const stored = {
      email: "student@uni.edu",
      college_name: "NIT Surathkal",
      degree_type: "Bachelor's (B.Tech / B.E.)",
      course_duration_years: 4,
      current_academic_year: 4,
    };
    const exact = compareAttestedProfile(stored, {
      user_id: "00000000-0000-0000-0000-000000000001",
      email: "student@uni.edu",
      institution: "NIT Surathkal",
      degree_type: "Bachelor's (B.Tech / B.E.)",
      course_duration_years: 4,
      current_academic_year: 4,
      decision: "verified",
      verification_source: "institutional_sso",
      verification_reference: "REF-100",
    });
    assert.equal(exact.matches, true);

    const mismatch = compareAttestedProfile(stored, {
      user_id: "00000000-0000-0000-0000-000000000001",
      email: "student@uni.edu",
      institution: "Other College",
      degree_type: "Bachelor's (B.Tech / B.E.)",
      course_duration_years: 4,
      current_academic_year: 2,
      decision: "verified",
      verification_source: "institutional_sso",
      verification_reference: "REF-101",
    });
    assert.equal(mismatch.matches, false);
    assert.deepEqual(mismatch.mismatches.sort(), ["current_academic_year", "institution"]);
  });

  it("distinguishes Official Directory, Independently Verified Listing, User Submitted, and Stale", () => {
    assert.equal(getRecordProvenanceDisplay({ record_kind: "official_directory", verification_status: "directory_reference" }).label, "Official Directory");
    assert.equal(getRecordProvenanceDisplay({ record_kind: "opportunity_listing", verification_status: "independently_verified" }).label, "Independently Verified Listing");
    assert.equal(getRecordProvenanceDisplay({ user_id: "u1", record_kind: "user_submitted", verification_status: "unverified" }).label, "User Submitted · Unverified");
    assert.equal(getRecordProvenanceDisplay({ record_kind: "official_directory", verification_status: "stale" }).label, "Stale · Re-check Required");
  });
});
