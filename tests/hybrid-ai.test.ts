import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  auditResumeLocally,
  computeSkillGapLocally,
  extractSkillsFromText,
  matchJobLocally,
  parseResumeTextLocally,
} from "../src/lib/ai/local-nlp.ts";
import { matchFastPathCommand } from "../src/lib/jarvis/fast-path.ts";
import { aiTelemetry } from "../src/lib/ai/telemetry.ts";
import { CentralAIOrchestrator } from "../src/lib/ai/orchestrator.ts";

describe("Hybrid AI: Local Processing First (0 Gemini tokens)", () => {
  it("handles known JARVIS navigation, dialog, wake-prefix, hyphenated, and polite command variations locally", () => {
    assert.equal(matchFastPathCommand("hello")?.intent, "reply");
    assert.equal(matchFastPathCommand("Hey JARVIS, upload my resume.")?.action, "open_resume_upload");
    assert.equal(matchFastPathCommand("Open the resume uploader.")?.action, "open_resume_upload");
    assert.equal(matchFastPathCommand("Take me to my skill-gap analysis.")?.action, "open_skill_gaps");
    assert.equal(matchFastPathCommand("Analyze my resume.")?.action, "analyze_resume");
    assert.equal(matchFastPathCommand("Show my portfolio.")?.action, "navigate_portfolio");
    assert.equal(matchFastPathCommand("Can you open my resume?")?.action, "navigate_resume");
    assert.equal(matchFastPathCommand("create a new resume")?.action, "open_resume_create");
    assert.equal(matchFastPathCommand("show my learning progress")?.action, "get_learning_progress");
    assert.equal(matchFastPathCommand("list my github repositories")?.action, "list_github_repos");
    assert.equal(matchFastPathCommand("show my productivity progress")?.action, "get_productivity_progress");

    const task = matchFastPathCommand("create a task to review SQL joins");
    assert.equal(task?.action, "create_task");
    assert.equal(task?.requiresConfirmation, true);
    assert.equal(task?.parameters?.title, "review SQL joins");

    // Complex / relative-date commands defer to Gemini
    assert.equal(matchFastPathCommand("create a task to submit lab report tomorrow"), null);
    assert.equal(matchFastPathCommand("add Rust and Docker to my profile skills"), null);
  });

  it("parses multi-line PDF/DOCX resume structures and preserves unrecognized sections without dropping data", () => {
    const raw = `Aarav Nair
Computer Science Undergraduate
Bengaluru, India
Email: aarav@university.edu | Phone: +91 9876543210
https://github.com/aarav-nair | https://linkedin.com/in/aarav-nair
Summary
Undergraduate building full-stack web tools with TypeScript and PostgreSQL.
Education
NIT Surathkal | 2023 - 2027
B.Tech Computer Science, CGPA: 8.9
• Relevant coursework in DBMS and Operating Systems
Skills
Languages: TypeScript, Python, SQL
Frameworks: React, Next.js, Docker
Projects
TaskFlow — Student task planner https://github.com/aarav-nair/taskflow
Tech: Next.js, Supabase, PostgreSQL
• Built real-time task board used by 120 students
Internships
Software Intern at Acme Labs | May 2025 - Jul 2025
• Reduced API latency by 30% using PostgreSQL indexing
Certifications
AWS Cloud Practitioner — Amazon | 2025
Achievements
• Finalist at National Hackathon 2025
Publications
• Survey of Student Productivity Systems (2025)`;

    const parsed = parseResumeTextLocally(raw, "aarav_resume.pdf");
    assert.equal(parsed.content.personal.full_name, "Aarav Nair");
    assert.equal(parsed.content.personal.email, "aarav@university.edu");
    assert.equal(parsed.content.personal.github_url, "https://github.com/aarav-nair");
    assert.equal(parsed.content.personal.linkedin_url, "https://linkedin.com/in/aarav-nair");
    assert.equal(parsed.content.education.length, 1);
    assert.equal(parsed.content.education[0]?.gpa, "8.9");
    assert.match(parsed.content.education[0]?.degree ?? "", /B\.Tech/i);
    assert.equal(parsed.content.projects.length, 1);
    assert.match(parsed.content.projects[0]?.description ?? "", /120 students/);
    assert.equal(parsed.content.projects[0]?.tech_stack, "Next.js, Supabase, PostgreSQL");
    assert.equal(parsed.content.internships.length, 1);
    assert.equal(parsed.content.internships[0]?.organization, "Acme Labs");
    assert.match(parsed.content.internships[0]?.description ?? "", /30%/);
    assert.equal(parsed.content.certifications.length, 1);
    assert.equal(parsed.content.achievements.length, 1);
    // Unrecognized section preserved instead of dropped
    assert.ok(parsed.preserved_other_sections.includes("Publications"));
    assert.ok(parsed.content.extracurriculars.some((x) => x.includes("[Publications]")));
    assert.equal(parsed.confidence, "high");
  });

  it("computes explainable weighted JD match scores and handles JDs with no recognizable skills honestly", () => {
    const parsed = parseResumeTextLocally(
      `Aarav Nair\naarav@test.edu\n+91 9876543210\nSummary\nPassionate computer science undergraduate building full-stack applications.\nEducation\nNITK, B.Tech Computer Science, 2023-2027\nSkills\nTypeScript, React, Next.js, SQL, PostgreSQL\nProjects\nStudent Portal - Built full-stack portal with Next.js and React`,
      "resume.pdf"
    );

    const audit = auditResumeLocally(parsed.content);
    assert.ok(audit.overall_score >= 60 && audit.overall_score <= 100);
    assert.ok(audit.missing_info.includes("Internships or work experience"));

    const match = matchJobLocally(
      parsed.content,
      [],
      "Hiring B.Tech Full-Stack Intern with TypeScript, React, Next.js, Docker, and GraphQL."
    );
    assert.equal(match.has_recognizable_requirements, true);
    assert.deepEqual(match.matching_skills.sort(), ["Next.js", "React", "TypeScript"]);
    assert.deepEqual(match.missing_skills.sort(), ["Docker", "GraphQL"]);
    assert.equal(match.score_breakdown.skill_coverage_score, 60);
    assert.equal(match.score_breakdown.experience_relevance_score, 40);
    assert.equal(match.score_breakdown.qualification_evidence_score, 100);
    // Weighted: round(60*0.65 + 40*0.25 + 100*0.10) = round(39 + 10 + 10) = 59
    assert.equal(match.match_score, 59);
    assert.match(match.qualification_match, /not externally verified/i);
    assert.match(match.explanation, /Skill coverage \(65%\)/);

    const emptyMatch = matchJobLocally(
      parsed.content,
      [],
      "Looking for a motivated individual with great attitude and passion for excellence."
    );
    assert.equal(emptyMatch.has_recognizable_requirements, false);
    assert.equal(emptyMatch.score_breakdown.skill_coverage_score, null);
    assert.match(emptyMatch.explanation, /cannot be calculated reliably/i);

    const skills = extractSkillsFromText("Built REST APIs using C++ and Node.js");
    assert.ok(skills.technical.includes("C++"));
    assert.ok(skills.technical.includes("Node.js"));
    assert.ok(skills.technical.includes("REST APIs"));
    assert.ok(!skills.technical.includes("JavaScript"), "Node.js must not falsely extract JavaScript");
  });

  it("refuses generic role fallback in skill gap analysis and separates explicit vs description-mentioned skills", () => {
    const parsed = parseResumeTextLocally(
      `Aarav Nair\naarav@test.edu\nSkills\nPython, SQL\nProjects\nBilling Service - Deployed REST APIs with Docker containers and Postgres database`,
      "resume.pdf"
    );

    // Unknown role without JD -> asks for clarification instead of guessing Software Developer
    const unknown = computeSkillGapLocally(parsed.content, [], "Marine Biologist", []);
    assert.equal(unknown.needs_clarification, true);
    assert.equal(unknown.requirement_source, "none");
    assert.equal(unknown.required_skills.length, 0);

    // Unknown role WITH JD -> derives real requirements from JD
    const fromJd = computeSkillGapLocally(
      parsed.content,
      [],
      "Platform Intern",
      [{ title: "Kubernetes Basics", skill_tags: ["Kubernetes"], external_url: "https://kubernetes.io/docs/" }],
      "Seeking intern skilled in Python, Docker, and Kubernetes."
    );
    assert.equal(fromJd.needs_clarification, false);
    assert.equal(fromJd.requirement_source, "job_description");
    assert.deepEqual(fromJd.current_skills, ["Python"]);
    assert.deepEqual(fromJd.partially_matching_skills, ["Docker"]);
    assert.deepEqual(fromJd.skill_gaps, ["Kubernetes"]);
    assert.match(fromJd.recommended_resources[0]?.reason ?? "", /Kubernetes/);
  });
});

describe("CentralAIOrchestrator: priority queue, dedup, retries, quota & circuit breaker", () => {
  it("reports per-server-instance in-memory rate limit scope honestly", () => {
    const orch = new CentralAIOrchestrator({ maxRpm: 10, maxConcurrent: 2 });
    const snap = orch.getHealthSnapshot();
    assert.equal(snap.rateLimit.scope, "per_server_instance_in_memory");
    assert.equal(snap.rateLimit.maxRpm, 10);
  });

  it("executes JARVIS_AI high-priority requests ahead of queued STUDENT_AI background tasks", async () => {
    aiTelemetry.reset();
    const orch = new CentralAIOrchestrator({ maxRpm: 60, maxConcurrent: 2 });
    const order: string[] = [];

    const bg1 = orch.generate(
      { service: "STUDENT_AI", systemInstruction: "s", prompt: "bg1" },
      async () => {
        await new Promise((r) => setTimeout(r, 80));
        order.push("bg1");
        return { text: '{"ok":1}', usage: { totalTokenCount: 10 } };
      }
    );
    const bg2 = orch.generate(
      { service: "STUDENT_AI", systemInstruction: "s", prompt: "bg2" },
      async () => {
        order.push("bg2");
        return { text: '{"ok":2}', usage: { totalTokenCount: 10 } };
      }
    );
    const jarvis = orch.generate(
      { service: "JARVIS_AI", systemInstruction: "s", prompt: "j1" },
      async () => {
        order.push("jarvis");
        return { text: '{"ok":3}', usage: { totalTokenCount: 5 } };
      }
    );

    await Promise.all([bg1, bg2, jarvis]);
    assert.equal(order[0], "jarvis", "JARVIS_AI must execute immediately in its reserved slot");
    const snap = aiTelemetry.snapshot();
    assert.equal(snap.totals.geminiCalls, 3);
    assert.equal(snap.totals.totalTokens, 25);
  });

  it("deduplicates concurrent identical requests into a single upstream call", async () => {
    aiTelemetry.reset();
    const orch = new CentralAIOrchestrator({ maxRpm: 60, maxConcurrent: 2 });
    let upstreamCalls = 0;
    const runner = async () => {
      upstreamCalls += 1;
      await new Promise((r) => setTimeout(r, 40));
      return { text: '{"cached":true}', usage: { totalTokenCount: 12 } };
    };

    const [a, b] = await Promise.all([
      orch.generate({ service: "STUDENT_AI", systemInstruction: "s", prompt: "p", dedupKey: "same" }, runner),
      orch.generate({ service: "STUDENT_AI", systemInstruction: "s", prompt: "p", dedupKey: "same" }, runner),
    ]);
    assert.equal(upstreamCalls, 1);
    assert.equal(a.deduplicated || b.deduplicated, true);
    assert.equal(aiTelemetry.snapshot().services.STUDENT_AI.dedupHits, 1);
  });

  it("does NOT retry hard QUOTA_EXHAUSTED errors and opens circuit breaker immediately", async () => {
    aiTelemetry.reset();
    const orch = new CentralAIOrchestrator({ maxRpm: 60, maxConcurrent: 2 });
    let attempts = 0;
    const failQuota = async () => {
      attempts += 1;
      const err = new Error("RESOURCE_EXHAUSTED: You exceeded your current quota") as Error & { status?: number };
      err.status = 429;
      throw err;
    };

    await assert.rejects(
      () => orch.generate({ service: "STUDENT_AI", systemInstruction: "s", prompt: "p" }, failQuota),
      /quota exhausted/i
    );
    assert.equal(attempts, 1, "Hard quota exhaustion must NOT retry");
    assert.equal(orch.isCircuitOpen(), true, "Circuit breaker must open immediately on quota exhaustion");
  });

  it("retries transient 503 errors with bounded backoff and opens circuit breaker after repeated outages", async () => {
    aiTelemetry.reset();
    const orch = new CentralAIOrchestrator({ maxRpm: 60, maxConcurrent: 2 });
    let attempts = 0;
    const fail503 = async () => {
      attempts += 1;
      const err = new Error("Service unavailable") as Error & { status?: number };
      err.status = 503;
      throw err;
    };

    for (let i = 0; i < 3; i++) {
      await assert.rejects(
        () => orch.generate({ service: "STUDENT_AI", systemInstruction: "s", prompt: "p" }, fail503)
      );
    }
    assert.equal(orch.isCircuitOpen(), true, "Circuit breaker should open after 3 consecutive failures");
    const attemptsBeforeOpen = attempts;
    await assert.rejects(
      () => orch.generate({ service: "STUDENT_AI", systemInstruction: "s", prompt: "p" }, fail503),
      /circuit breaker/i
    );
    assert.equal(attempts, attemptsBeforeOpen, "Open circuit breaker must fail fast without calling upstream");
    assert.ok(aiTelemetry.snapshot().services.STUDENT_AI.retries > 0);
  });
});
