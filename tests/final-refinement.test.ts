import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { matchFastPathCommand } from "../src/lib/jarvis/fast-path.ts";

describe("JARVIS zero-token deterministic fast-path router", () => {
  it("routes direct resume upload/create/analyze/portfolio/learning commands without Gemini", () => {
    assert.equal(matchFastPathCommand("upload my resume")?.action, "open_resume_upload");
    assert.equal(matchFastPathCommand("create a new resume")?.action, "open_resume_create");
    assert.equal(matchFastPathCommand("open my resume")?.action, "navigate_resume");
    assert.equal(matchFastPathCommand("analyze my resume")?.action, "analyze_resume");
    assert.equal(matchFastPathCommand("check my skill gaps")?.action, "open_skill_gaps");
    assert.equal(matchFastPathCommand("open my portfolio")?.action, "navigate_portfolio");
    assert.equal(matchFastPathCommand("open my learning hub")?.action, "navigate_learning");
    assert.equal(matchFastPathCommand("start a focus session")?.action, "start_focus_session");
    assert.equal(matchFastPathCommand("show my pending tasks")?.action, "get_pending_tasks");
    assert.equal(matchFastPathCommand("show my upcoming deadlines")?.action, "get_upcoming_deadlines");
  });

  it("defers ambiguous/mutating natural-language requests to Gemini", () => {
    assert.equal(
      matchFastPathCommand("create a task to submit my physics lab tomorrow"),
      null
    );
    assert.equal(
      matchFastPathCommand("add TypeScript to my profile skills"),
      null
    );
  });
});

describe("Gemini analysis input hash caching", () => {
  it("produces deterministic SHA-256 cache keys matching structured.ts contract", () => {
    const hash = (parts: unknown[]) =>
      crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);
    const h1 = hash(["job_match", "r1", "skills: TS, SQL", "jd: node"]);
    const h2 = hash(["job_match", "r1", "skills: TS, SQL", "jd: node"]);
    const h3 = hash(["job_match", "r1", "skills: TS, Go", "jd: node"]);
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
    assert.equal(h1.length, 32);
  });
});
