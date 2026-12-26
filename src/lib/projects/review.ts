/**
 * Deterministic Project Readiness Review Helper.
 * Never fabricates project achievements, technical details, or outcomes.
 */

export interface ProjectReviewResult {
  status: "needs_review" | "ready_to_publish";
  score: number;
  completed: string[];
  missing: string[];
  invalidLinks: string[];
  suggestions: string[];
  reviewedAt: string;
}

function isValidHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function reviewProjectReadiness(project: {
  title?: string | null;
  short_summary?: string | null;
  description?: string | null;
  category?: string | null;
  tech_stack?: string[] | null;
  contribution?: string | null;
  outcomes?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  repo_url?: string | null;
  live_url?: string | null;
  status?: string | null;
}): ProjectReviewResult {
  const completed: string[] = [];
  const missing: string[] = [];
  const invalidLinks: string[] = [];
  const suggestions: string[] = [];

  if (project.title && project.title.trim().length >= 3) {
    completed.push("Project title");
  } else {
    missing.push("Clear project title (at least 3 characters)");
  }

  if (project.short_summary && project.short_summary.trim().length >= 15) {
    completed.push("Short summary");
  } else {
    missing.push("Short summary (1 concise sentence describing what it does)");
  }

  if (project.description && project.description.trim().length >= 40) {
    completed.push("Full project description");
  } else {
    missing.push("Detailed project description (at least 40 characters)");
    suggestions.push("Explain the problem solved, architecture, and key features you actually built.");
  }

  if (project.category && project.category.trim().length > 0) {
    completed.push("Project category");
  } else {
    missing.push("Project category");
  }

  if (Array.isArray(project.tech_stack) && project.tech_stack.length > 0) {
    completed.push(`Technologies (${project.tech_stack.length} listed)`);
  } else {
    missing.push("Technologies used");
    suggestions.push("List the real languages, frameworks, and tools used in this project.");
  }

  if (project.contribution && project.contribution.trim().length >= 15) {
    completed.push("Individual contribution");
  } else {
    missing.push("Your individual contribution");
    suggestions.push("Clarify what you personally designed, coded, tested, or coordinated.");
  }

  if (project.outcomes && project.outcomes.trim().length >= 10) {
    completed.push("Outcomes / results");
  } else {
    suggestions.push("Add honest outcomes or lessons learned (only verified results, never invented metrics).");
  }

  if (project.start_date) {
    completed.push("Timeline start date");
  } else {
    suggestions.push("Add a start date (and completion date if finished) for timeline clarity.");
  }

  if (project.repo_url && project.repo_url.trim().length > 0) {
    if (isValidHttpUrl(project.repo_url)) {
      completed.push("Valid repository link");
    } else {
      invalidLinks.push(`Repository URL is not a valid http/https link: ${project.repo_url}`);
    }
  } else {
    suggestions.push("Add a GitHub/repository URL if the source code is public.");
  }

  if (project.live_url && project.live_url.trim().length > 0) {
    if (isValidHttpUrl(project.live_url)) {
      completed.push("Valid live demo link");
    } else {
      invalidLinks.push(`Live URL is not a valid http/https link: ${project.live_url}`);
    }
  }

  const totalCore = 6; // title, summary, description, category, tech_stack, contribution
  const coreMet = [
    Boolean(project.title && project.title.trim().length >= 3),
    Boolean(project.short_summary && project.short_summary.trim().length >= 15),
    Boolean(project.description && project.description.trim().length >= 40),
    Boolean(project.category && project.category.trim().length > 0),
    Boolean(Array.isArray(project.tech_stack) && project.tech_stack.length > 0),
    Boolean(project.contribution && project.contribution.trim().length >= 15),
  ].filter(Boolean).length;

  const score = Math.round((coreMet / totalCore) * 100);
  const ready = coreMet >= 4 && invalidLinks.length === 0;

  return {
    status: ready ? "ready_to_publish" : "needs_review",
    score,
    completed,
    missing,
    invalidLinks,
    suggestions,
    reviewedAt: new Date().toISOString(),
  };
}
