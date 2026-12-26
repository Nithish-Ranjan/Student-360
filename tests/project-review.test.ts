import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { reviewProjectReadiness } from "../src/lib/projects/review.ts";

describe("Project Review & Publication Readiness", () => {
  it("flags incomplete drafts as needs_review without inventing details", () => {
    const res = reviewProjectReadiness({
      title: "App",
      short_summary: "Too short",
      description: "",
      category: "",
      tech_stack: [],
      contribution: "",
    });
    assert.equal(res.status, "needs_review");
    assert.ok(res.missing.length >= 4);
    assert.ok(res.suggestions.length > 0);
  });

  it("blocks invalid non-http URLs even when content is complete", () => {
    const res = reviewProjectReadiness({
      title: "Campus Planner",
      short_summary: "Organizes timetables and assignment deadlines cleanly.",
      description: "Built a full-stack academic planner with real Supabase persistence and calendar scheduling.",
      category: "Web Application",
      tech_stack: ["Next.js", "TypeScript", "Supabase"],
      contribution: "Designed database schema, API routes, and responsive UI.",
      repo_url: "javascript:alert(1)",
    });
    assert.equal(res.status, "needs_review");
    assert.equal(res.invalidLinks.length, 1);
  });

  it("marks well-documented projects with valid links as ready_to_publish", () => {
    const res = reviewProjectReadiness({
      title: "Campus Planner",
      short_summary: "Organizes timetables and assignment deadlines cleanly.",
      description: "Built a full-stack academic planner with real Supabase persistence and calendar scheduling.",
      category: "Web Application",
      tech_stack: ["Next.js", "TypeScript", "Supabase"],
      contribution: "Designed database schema, API routes, and responsive UI.",
      outcomes: "Used by 40 classmates during exam week.",
      repo_url: "https://github.com/student/campus-planner",
    });
    assert.equal(res.status, "ready_to_publish");
    assert.equal(res.invalidLinks.length, 0);
    assert.equal(res.score, 100);
  });
});
