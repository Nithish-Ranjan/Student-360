import type { StudentProfile } from "@/types/database";
import type { ResumeContent } from "@/types/phase2";

export function buildInitialResumeContent(profile: StudentProfile | null): ResumeContent {
  const education = [];
  if (profile && (profile.college_name || profile.course_name || profile.degree_type)) {
    education.push({
      id: "edu-primary",
      institution: profile.college_name ?? "",
      degree: profile.degree_type ?? "",
      field: profile.course_name ?? profile.department ?? "",
      start_date: "",
      end_date: profile.expected_graduation_year
        ? String(profile.expected_graduation_year)
        : "",
      gpa: "",
      highlights: "",
    });
  }

  return {
    personal: {
      full_name: profile?.full_name ?? "",
      email: profile?.email ?? "",
      phone: profile?.phone ?? "",
      location: "",
      linkedin_url: "",
      github_url: "",
      portfolio_url: "",
      headline: profile?.course_name ?? "",
    },
    summary: profile?.career_goals ?? "",
    education,
    technical_skills: profile?.skills ? [...profile.skills] : [],
    soft_skills: [],
    projects: [],
    internships: [],
    work_experience: [],
    certifications: [],
    achievements: [],
    extracurriculars: [],
  };
}

export function resumeContentToPlainText(content: ResumeContent): string {
  const lines: string[] = [];
  const p = content.personal;
  if (p.full_name) lines.push(`Name: ${p.full_name}`);
  if (p.headline) lines.push(`Headline: ${p.headline}`);
  if (p.email) lines.push(`Email: ${p.email}`);
  if (p.phone) lines.push(`Phone: ${p.phone}`);
  if (p.location) lines.push(`Location: ${p.location}`);
  if (p.linkedin_url) lines.push(`LinkedIn: ${p.linkedin_url}`);
  if (p.github_url) lines.push(`GitHub: ${p.github_url}`);
  if (p.portfolio_url) lines.push(`Portfolio: ${p.portfolio_url}`);

  if (content.summary) lines.push(`\nSummary:\n${content.summary}`);

  if (content.education.length > 0) {
    lines.push("\nEducation:");
    for (const e of content.education) {
      lines.push(
        `- ${e.degree} ${e.field} at ${e.institution} (${e.start_date} - ${e.end_date}) ${e.gpa ? `GPA: ${e.gpa}` : ""} ${e.highlights}`.trim()
      );
    }
  }

  if (content.technical_skills.length > 0) {
    lines.push(`\nTechnical Skills: ${content.technical_skills.join(", ")}`);
  }
  if (content.soft_skills.length > 0) {
    lines.push(`\nSoft Skills: ${content.soft_skills.join(", ")}`);
  }

  if (content.projects.length > 0) {
    lines.push("\nProjects:");
    for (const pr of content.projects) {
      lines.push(
        `- ${pr.name} (${pr.role}) [${pr.tech_stack}] ${pr.start_date}-${pr.end_date}: ${pr.description}`
      );
    }
  }

  if (content.internships.length > 0) {
    lines.push("\nInternships:");
    for (const ex of content.internships) {
      lines.push(
        `- ${ex.role} at ${ex.organization} (${ex.start_date} - ${ex.current ? "Present" : ex.end_date}): ${ex.description}`
      );
    }
  }

  if (content.work_experience.length > 0) {
    lines.push("\nWork Experience:");
    for (const ex of content.work_experience) {
      lines.push(
        `- ${ex.role} at ${ex.organization} (${ex.start_date} - ${ex.current ? "Present" : ex.end_date}): ${ex.description}`
      );
    }
  }

  if (content.certifications.length > 0) {
    lines.push("\nCertifications:");
    for (const c of content.certifications) {
      lines.push(`- ${c.name} by ${c.issuer} (${c.date})`);
    }
  }

  if (content.achievements.length > 0) {
    lines.push(`\nAchievements:\n${content.achievements.map((a) => `- ${a}`).join("\n")}`);
  }
  if (content.extracurriculars.length > 0) {
    lines.push(
      `\nExtracurriculars:\n${content.extracurriculars.map((a) => `- ${a}`).join("\n")}`
    );
  }

  return lines.join("\n").trim();
}
