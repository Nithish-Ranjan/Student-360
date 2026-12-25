import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checkHigherEducationEligibility,
  computeOpportunityRelevance,
  evaluateScholarshipEligibility,
} from "../src/lib/phase3/eligibility.ts";
import { matchFastPathCommand } from "../src/lib/jarvis/fast-path.ts";
import {
  higherEdProgramCreateSchema,
  opportunityCreateSchema,
  researchSavePaperSchema,
  scholarshipCreateSchema,
} from "../src/lib/phase3/validation.ts";

describe("Phase 3: Higher Education Final-Year Eligibility Gate", () => {
  it("locks non-final-year students across 2-, 3-, 4-, and 5-year degrees", () => {
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 1, course_duration_years: 2, expected_graduation_year: 2027, degree_type: "Master's" }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 2, course_duration_years: 3, expected_graduation_year: 2027, degree_type: "B.Sc" }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 3, course_duration_years: 4, expected_graduation_year: 2027, degree_type: "B.Tech" }).unlocked, false);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 4, course_duration_years: 5, expected_graduation_year: 2027, degree_type: "Integrated" }).unlocked, false);
  });

  it("unlocks verified final-year students regardless of course duration", () => {
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 2, course_duration_years: 2, expected_graduation_year: 2027, degree_type: "Master's" }).unlocked, true);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 3, course_duration_years: 3, expected_graduation_year: 2027, degree_type: "B.Sc" }).unlocked, true);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 4, course_duration_years: 4, expected_graduation_year: 2027, degree_type: "B.Tech" }).unlocked, true);
    assert.equal(checkHigherEducationEligibility({ current_academic_year: 5, course_duration_years: 5, expected_graduation_year: 2027, degree_type: "Integrated" }).unlocked, true);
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
    assert.equal(higherEdProgramCreateSchema.safeParse({ entry_type: "entrance_exam", name: "GATE", institution: "IIT", description: "Valid description here", official_url: "https://gate2026.iitg.ac.in/" }).success, true);
  });
});
