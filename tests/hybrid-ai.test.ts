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
  it("handles known JARVIS navigation, dialog, read, greeting, and simple task commands locally", () => {
    assert.equal(matchFastPathCommand("hello")?.intent, "reply");
    assert.equal(matchFastPathCommand("open my resume")?.action, "navigate_resume");
    assert.equal(matchFastPathCommand("upload my resume")?.action, "open_resume_upload");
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

  it("extracts skills and parses a real resume text locally without Gemini", () => {
    const raw = `Aarav Nair
Email: aarav@university.edu | Phone: +91 9876543210
https://github.com/aarav-nair
Summary
Undergraduate building full-stack web tools with TypeScript and PostgreSQL.
Education
B.Tech Computer Science, NIT Surathkal 2023-2027 GPA 8.9
Skills
TypeScript, React, Next.js, Python, SQL, PostgreSQL, Docker
Projects
TaskFlow - Student task planner built with Next.js and Supabase`;

    const parsed = parseResumeTextLocally(raw, "aarav_resume.pdf");
    assert.equal(parsed.content.personal.full_name, "Aarav Nair");
    assert.equal(parsed.content.personal.email, "aarav@university.edu");
    assert.equal(parsed.content.personal.github_url, "https://github.com/aarav-nair");
    assert.ok(parsed.content.technical_skills.includes("TypeScript"));
    assert.ok(parsed.content.technical_skills.includes("PostgreSQL"));
    assert.ok(parsed.content.education.length === 1);
    assert.ok(parsed.content.projects.length === 1);
    assert.equal(parsed.confidence, "high");
  });

  it("computes deterministic resume audit, JD match, and skill gap results offline", () => {
    const parsed = parseResumeTextLocally(
      `Aarav Nair\naarav@test.edu\n+91 9876543210\nSummary\nPassionate computer science undergraduate building full-stack applications with strong backend skills.\nEducation\nNITK 2023-2027\nSkills\nTypeScript, React, Next.js, SQL, PostgreSQL\nProjects\nStudent Portal - Built full-stack portal\nCampus App - Deployed React dashboard`,
      "resume.pdf"
    );

    const audit = auditResumeLocally(parsed.content);
    assert.ok(audit.overall_score >= 60 && audit.overall_score <= 100);
    assert.ok(audit.strengths.length > 0);
    assert.ok(audit.missing_info.includes("Internships or work experience"));

    const match = matchJobLocally(
      parsed.content,
      [],
      "Hiring Full-Stack Intern with TypeScript, React, Next.js, Docker, and GraphQL."
    );
    assert.equal(match.match_score, 60);
    assert.deepEqual(match.matching_skills.sort(), ["Next.js", "React", "TypeScript"]);
    assert.deepEqual(match.missing_skills.sort(), ["Docker", "GraphQL"]);

    const gap = computeSkillGapLocally(
      parsed.content,
      [],
      "Backend Developer",
      [{ title: "Docker Guide", skill_tags: ["Docker"], external_url: "https://docs.docker.com/" }]
    );
    assert.ok(gap.current_skills.includes("PostgreSQL"));
    assert.ok(gap.skill_gaps.includes("Docker"));
    assert.equal(gap.recommended_resources[0]?.url, "https://docs.docker.com/");

    const skills = extractSkillsFromText("Built REST APIs using C++ and Node.js");
    assert.ok(skills.technical.includes("C++"));
    assert.ok(skills.technical.includes("Node.js"));
    assert.ok(skills.technical.includes("REST APIs"));
  });
});

describe("CentralAIOrchestrator: priority queue, dedup, retries & circuit breaker", () => {
  it("executes JARVIS_AI high-priority requests ahead of queued STUDENT_AI background tasks", async () => {
    aiTelemetry.reset();
    const orch = new CentralAIOrchestrator({ maxRpm: 60, maxConcurrent: 2 });
    const order: string[] = [];

    // Occupy background slot with a slow task
    const bg1 = orch.generate(
      { service: "STUDENT_AI", systemInstruction: "s", prompt: "bg1" },
      async () => {
        await new Promise((r) => setTimeout(r, 80));
        order.push("bg1");
        return { text: '{"ok":1}', usage: { totalTokenCount: 10 } };
      }
    );
    // Queue a second background task (must wait behind bg1 since maxBackground = maxConcurrent - 1 = 1!)
    const bg2 = orch.generate(
      { service: "STUDENT_AI", systemInstruction: "s", prompt: "bg2" },
      async () => {
        order.push("bg2");
        return { text: '{"ok":2}', usage: { totalTokenCount: 10 } };
      }
    );
    // High-priority JARVIS call arrives while bg1 is running and bg2 is queued -> MUST preempt bg2!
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
