import type { ResumeContent } from "@/types/phase2";

/**
 * Deterministic, zero-token local NLP utilities for STUDENT 360.
 * Runs BEFORE Gemini to extract structured resume fields, match skills,
 * audit resume completeness, and compute skill gaps even when Gemini is offline.
 */

interface SkillEntry {
  canonical: string;
  patterns: RegExp[];
  group: "technical" | "soft";
}

const SKILL_TAXONOMY: SkillEntry[] = [
  { canonical: "JavaScript", patterns: [/\bjavascript\b/i, /(?<![.\w-])js\b/i, /\bes6\b/i], group: "technical" },
  { canonical: "TypeScript", patterns: [/\btypescript\b/i, /(?<![.\w-])ts\b/i], group: "technical" },
  { canonical: "Python", patterns: [/\bpython\b/i], group: "technical" },
  { canonical: "Java", patterns: [/\bjava\b(?!\s*script)/i], group: "technical" },
  { canonical: "C++", patterns: [/(?:^|[\s,;/(\[])c\+\+(?:$|[\s,;/)\]])/i, /\bcpp\b/i], group: "technical" },
  { canonical: "C#", patterns: [/(?:^|[\s,;/(\[])c#(?:$|[\s,;/)\]])/i, /\bcsharp\b/i], group: "technical" },
  { canonical: "C", patterns: [/(?:^|[\s,;/(\[])C(?=$|[\s,;/)\]])/], group: "technical" },
  { canonical: "Go", patterns: [/\bgolang\b/i, /\bgo language\b/i], group: "technical" },
  { canonical: "Rust", patterns: [/\brust\b/i], group: "technical" },
  { canonical: "React", patterns: [/\breact(?:\.js|js)?\b/i], group: "technical" },
  { canonical: "Next.js", patterns: [/\bnext(?:\.js|js)\b/i], group: "technical" },
  { canonical: "Vue.js", patterns: [/\bvue(?:\.js|js)?\b/i], group: "technical" },
  { canonical: "Angular", patterns: [/\bangular\b/i], group: "technical" },
  { canonical: "HTML", patterns: [/\bhtml5?\b/i], group: "technical" },
  { canonical: "CSS", patterns: [/\bcss3?\b/i], group: "technical" },
  { canonical: "Tailwind CSS", patterns: [/\btailwind(?:\s*css)?\b/i], group: "technical" },
  { canonical: "Node.js", patterns: [/\bnode(?:\.js|js)?\b/i], group: "technical" },
  { canonical: "Express", patterns: [/\bexpress(?:\.js|js)?\b/i], group: "technical" },
  { canonical: "Django", patterns: [/\bdjango\b/i], group: "technical" },
  { canonical: "Flask", patterns: [/\bflask\b/i], group: "technical" },
  { canonical: "FastAPI", patterns: [/\bfastapi\b/i], group: "technical" },
  { canonical: "Spring Boot", patterns: [/\bspring\s*boot\b/i], group: "technical" },
  { canonical: "REST APIs", patterns: [/\brest(?:ful)?\s*apis?\b/i], group: "technical" },
  { canonical: "GraphQL", patterns: [/\bgraphql\b/i], group: "technical" },
  { canonical: "SQL", patterns: [/\bsql\b/i], group: "technical" },
  { canonical: "PostgreSQL", patterns: [/\bpostgres(?:ql)?\b/i], group: "technical" },
  { canonical: "MySQL", patterns: [/\bmysql\b/i], group: "technical" },
  { canonical: "MongoDB", patterns: [/\bmongodb\b/i, /\bmongo\b/i], group: "technical" },
  { canonical: "Redis", patterns: [/\bredis\b/i], group: "technical" },
  { canonical: "Supabase", patterns: [/\bsupabase\b/i], group: "technical" },
  { canonical: "Firebase", patterns: [/\bfirebase\b/i], group: "technical" },
  { canonical: "Git", patterns: [/\bgit\b/i], group: "technical" },
  { canonical: "GitHub", patterns: [/\bgithub\b/i], group: "technical" },
  { canonical: "Docker", patterns: [/\bdocker\b/i], group: "technical" },
  { canonical: "Kubernetes", patterns: [/\bkubernetes\b/i, /\bk8s\b/i], group: "technical" },
  { canonical: "AWS", patterns: [/\baws\b/i, /\bamazon web services\b/i], group: "technical" },
  { canonical: "Azure", patterns: [/\bazure\b/i], group: "technical" },
  { canonical: "GCP", patterns: [/\bgcp\b/i, /\bgoogle cloud\b/i], group: "technical" },
  { canonical: "CI/CD", patterns: [/\bci\s*\/\s*cd\b/i, /\bgithub actions\b/i], group: "technical" },
  { canonical: "Linux", patterns: [/\blinux\b/i, /\bubuntu\b/i], group: "technical" },
  { canonical: "Machine Learning", patterns: [/\bmachine\s+learning\b/i, /\bml\b/i], group: "technical" },
  { canonical: "Deep Learning", patterns: [/\bdeep\s+learning\b/i], group: "technical" },
  { canonical: "PyTorch", patterns: [/\bpytorch\b/i], group: "technical" },
  { canonical: "TensorFlow", patterns: [/\btensorflow\b/i], group: "technical" },
  { canonical: "Scikit-learn", patterns: [/\bscikit-?learn\b/i, /\bsklearn\b/i], group: "technical" },
  { canonical: "Pandas", patterns: [/\bpandas\b/i], group: "technical" },
  { canonical: "NumPy", patterns: [/\bnumpy\b/i], group: "technical" },
  { canonical: "Data Structures & Algorithms", patterns: [/\bdsa\b/i, /\bdata structures\b/i, /\balgorithms\b/i], group: "technical" },
  { canonical: "System Design", patterns: [/\bsystem\s+design\b/i, /\bdistributed systems\b/i], group: "technical" },
  { canonical: "Testing", patterns: [/\bunit test(?:ing|s)?\b/i, /\bjest\b/i, /\bplaywright\b/i, /\bcypress\b/i, /\bpytest\b/i], group: "technical" },
  { canonical: "Figma", patterns: [/\bfigma\b/i], group: "technical" },
  { canonical: "Power BI", patterns: [/\bpower\s*bi\b/i], group: "technical" },
  { canonical: "Tableau", patterns: [/\btableau\b/i], group: "technical" },
  { canonical: "Excel", patterns: [/\bexcel\b/i], group: "technical" },
  { canonical: "Communication", patterns: [/\bcommunication\b/i], group: "soft" },
  { canonical: "Teamwork", patterns: [/\bteam\s*work\b/i, /\bcollaboration\b/i], group: "soft" },
  { canonical: "Leadership", patterns: [/\bleadership\b/i, /\bmentoring\b/i], group: "soft" },
  { canonical: "Problem Solving", patterns: [/\bproblem[\s-]solving\b/i], group: "soft" },
  { canonical: "Time Management", patterns: [/\btime\s+management\b/i], group: "soft" },
];

const ROLE_SKILL_MATRIX: { match: RegExp; skills: string[] }[] = [
  {
    match: /full[\s-]?stack/i,
    skills: ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "REST APIs", "SQL", "PostgreSQL", "Git", "Docker", "Testing"],
  },
  {
    match: /front[\s-]?end|ui\s*engineer|web\s+developer/i,
    skills: ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js", "Tailwind CSS", "REST APIs", "Git", "Testing", "Figma"],
  },
  {
    match: /back[\s-]?end|api\s+engineer/i,
    skills: ["Node.js", "Python", "SQL", "PostgreSQL", "REST APIs", "Redis", "Docker", "Git", "CI/CD", "System Design", "Testing"],
  },
  {
    match: /data\s+scientist|machine\s+learning|\bml\b|\bai\b/i,
    skills: ["Python", "SQL", "Pandas", "NumPy", "Machine Learning", "Deep Learning", "Scikit-learn", "PyTorch", "TensorFlow", "Git", "Docker"],
  },
  {
    match: /data\s+analyst|business\s+analyst/i,
    skills: ["SQL", "Python", "Excel", "Pandas", "Power BI", "Tableau", "Communication", "Problem Solving"],
  },
  {
    match: /devops|cloud|sre/i,
    skills: ["Linux", "Docker", "Kubernetes", "CI/CD", "AWS", "Git", "Python", "System Design"],
  },
  {
    match: /software|sde|swe|developer/i,
    skills: ["Data Structures & Algorithms", "Git", "SQL", "REST APIs", "TypeScript", "Python", "Testing", "Docker", "System Design"],
  },
];

export function extractSkillsFromText(text: string): {
  technical: string[];
  soft: string[];
} {
  const technical: string[] = [];
  const soft: string[] = [];
  for (const entry of SKILL_TAXONOMY) {
    if (entry.patterns.some((p) => p.test(text))) {
      if (entry.group === "technical") technical.push(entry.canonical);
      else soft.push(entry.canonical);
    }
  }
  return { technical, soft };
}

/**
 * Deterministic local resume text parser. Runs with 0 Gemini API calls!
 */
export function parseResumeTextLocally(
  rawText: string,
  fileName: string
): {
  title: string;
  content: ResumeContent;
  missing_fields: string[];
  uncertain_fields: string[];
  confidence: "high" | "medium" | "low";
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = rawText.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}/);
  const linkedinMatch = rawText.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[^\s|,)]+/i);
  const githubMatch = rawText.match(/https?:\/\/(?:www\.)?github\.com\/[^\s|,)]+/i);

  // First non-contact line is normally the student's name
  const firstLine = lines[0] ?? "";
  const guessedName =
    firstLine.length >= 2 &&
    firstLine.length <= 60 &&
    !firstLine.includes("@") &&
    !/^(resume|curriculum vitae|cv)$/i.test(firstLine)
      ? firstLine.split(/[|•\-–]/)[0]!.trim()
      : "";

  const skillsFound = extractSkillsFromText(rawText);

  // Section slicing by common headings
  const headingMap: { key: string; re: RegExp }[] = [
    { key: "summary", re: /^(?:professional\s+)?(?:summary|objective|profile|about)\b:?/i },
    { key: "education", re: /^education\b:?/i },
    { key: "skills", re: /^(?:technical\s+)?skills?\b:?/i },
    { key: "projects", re: /^(?:selected\s+|key\s+)?projects?\b:?/i },
    { key: "internships", re: /^internships?\b:?/i },
    { key: "experience", re: /^(?:work\s+|professional\s+)?experience\b:?/i },
    { key: "certifications", re: /^certifications?\b:?/i },
    { key: "achievements", re: /^(?:achievements?|awards?|honors?|honours?)\b:?/i },
    { key: "extracurriculars", re: /^(?:extracurriculars?|activities|volunteering)\b:?/i },
  ];

  const sections: Record<string, string[]> = {};
  let currentKey = "";
  for (const line of lines.slice(1)) {
    const matched = headingMap.find((h) => h.re.test(line));
    if (matched) {
      currentKey = matched.key;
      const inlineRest = line.replace(matched.re, "").trim();
      sections[currentKey] = sections[currentKey] ?? [];
      if (inlineRest) sections[currentKey]!.push(inlineRest);
      continue;
    }
    if (currentKey) {
      sections[currentKey] = sections[currentKey] ?? [];
      sections[currentKey]!.push(line);
    }
  }

  // Pull raw comma-separated skills inside Skills section if taxonomy missed custom tools
  const extraSkills: string[] = [];
  if (sections.skills) {
    for (const ln of sections.skills) {
      for (const token of ln.split(/[,;|•]/)) {
        const clean = token.replace(/^[\-\s:]+/, "").trim();
        if (clean.length >= 2 && clean.length <= 32 && !/\s{3,}/.test(clean)) {
          if (!skillsFound.technical.some((s) => s.toLowerCase() === clean.toLowerCase())) {
            extraSkills.push(clean);
          }
        }
      }
    }
  }

  const education = (sections.education ?? []).slice(0, 3).map((ln, idx) => {
    const gpaMatch = ln.match(/(?:gpa|cgpa)[:\s]*([0-9]+(?:\.[0-9]+)?(?:\s*\/\s*[0-9]+(?:\.[0-9]+)?)?)/i);
    const years = ln.match(/(20\d{2})\s*[-–]\s*(20\d{2}|present|expected)/i);
    return {
      id: `edu-${idx + 1}`,
      institution: ln.slice(0, 140),
      degree: "",
      field: "",
      start_date: years?.[1] ?? "",
      end_date: years?.[2] ?? "",
      gpa: gpaMatch?.[1] ?? "",
      highlights: "",
    };
  });

  const projects = (sections.projects ?? []).slice(0, 5).map((ln, idx) => {
    const [head, ...rest] = ln.split(/[-–:]/);
    return {
      id: `proj-${idx + 1}`,
      name: (head ?? ln).trim().slice(0, 120),
      role: "",
      tech_stack: "",
      url: "",
      start_date: "",
      end_date: "",
      description: rest.join(" - ").trim().slice(0, 600),
    };
  });

  const internships = (sections.internships ?? []).slice(0, 4).map((ln, idx) => ({
    id: `int-${idx + 1}`,
    organization: ln.slice(0, 120),
    role: "Intern",
    location: "",
    start_date: "",
    end_date: "",
    current: false,
    description: "",
  }));

  const work_experience = (sections.experience ?? []).slice(0, 4).map((ln, idx) => ({
    id: `exp-${idx + 1}`,
    organization: ln.slice(0, 120),
    role: "",
    location: "",
    start_date: "",
    end_date: "",
    current: false,
    description: "",
  }));

  const certifications = (sections.certifications ?? []).slice(0, 6).map((ln, idx) => ({
    id: `cert-${idx + 1}`,
    name: ln.slice(0, 140),
    issuer: "",
    date: "",
    url: "",
  }));

  const content: ResumeContent = {
    personal: {
      full_name: guessedName,
      email: emailMatch?.[0] ?? "",
      phone: phoneMatch?.[0]?.trim() ?? "",
      location: "",
      linkedin_url: linkedinMatch?.[0] ?? "",
      github_url: githubMatch?.[0] ?? "",
      portfolio_url: "",
      headline: "",
    },
    summary: (sections.summary ?? []).join(" ").slice(0, 1000),
    education,
    technical_skills: Array.from(new Set([...skillsFound.technical, ...extraSkills])).slice(0, 40),
    soft_skills: skillsFound.soft,
    projects,
    internships,
    work_experience,
    certifications,
    achievements: (sections.achievements ?? []).slice(0, 10),
    extracurriculars: (sections.extracurriculars ?? []).slice(0, 10),
  };

  const missing: string[] = [];
  if (!content.personal.full_name) missing.push("Full name");
  if (!content.personal.email) missing.push("Email address");
  if (!content.personal.phone) missing.push("Phone number");
  if (!content.summary) missing.push("Professional summary");
  if (content.education.length === 0) missing.push("Education");
  if (content.technical_skills.length === 0) missing.push("Technical skills");
  if (content.projects.length === 0) missing.push("Projects");
  if (content.internships.length === 0 && content.work_experience.length === 0) {
    missing.push("Internships / work experience");
  }

  const uncertain: string[] = [];
  if (education.length > 0 && !education[0]!.degree) {
    uncertain.push("Education lines were captured raw—please split degree, field, and institution.");
  }
  if (work_experience.length > 0 || internships.length > 0) {
    uncertain.push("Please verify organization names, roles, and dates for experience entries.");
  }

  const foundScore =
    (guessedName ? 1 : 0) +
    (content.personal.email ? 1 : 0) +
    (education.length > 0 ? 1 : 0) +
    (content.technical_skills.length > 0 ? 1 : 0) +
    (projects.length > 0 || work_experience.length > 0 || internships.length > 0 ? 1 : 0);

  return {
    title: fileName.replace(/\.(pdf|docx)$/i, "").slice(0, 100) || "Imported Resume",
    content,
    missing_fields: missing,
    uncertain_fields: uncertain,
    confidence: foundScore >= 4 ? "high" : foundScore >= 2 ? "medium" : "low",
  };
}

/**
 * Deterministic local resume quality audit (0 Gemini tokens).
 */
export function auditResumeLocally(content: ResumeContent) {
  let score = 0;
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const missing_info: string[] = [];
  const recommendations: string[] = [];

  if (content.personal.full_name && content.personal.email) {
    score += 15;
    strengths.push("Core contact details (name and email) are present.");
  } else {
    missing_info.push("Full name or email address");
  }
  if (content.personal.phone) score += 5;
  else missing_info.push("Phone number");

  if (content.personal.github_url || content.personal.linkedin_url || content.personal.portfolio_url) {
    score += 8;
    strengths.push("Includes professional profile/portfolio links.");
  } else {
    recommendations.push("Add LinkedIn, GitHub, or portfolio links so reviewers can verify your work.");
  }

  if (content.summary.trim().length >= 60) {
    score += 12;
    strengths.push("Contains a substantive professional summary.");
  } else if (content.summary.trim().length > 0) {
    score += 5;
    weaknesses.push("Professional summary is very brief.");
    recommendations.push("Expand your summary to 2–3 sentences describing your focus and core strengths.");
  } else {
    missing_info.push("Professional summary");
  }

  if (content.education.length > 0) {
    score += 15;
    strengths.push(`Lists ${content.education.length} education record(s).`);
  } else {
    missing_info.push("Education section");
  }

  if (content.technical_skills.length >= 5) {
    score += 15;
    strengths.push(`Strong skills visibility (${content.technical_skills.length} technical skills listed).`);
  } else if (content.technical_skills.length > 0) {
    score += 8;
    weaknesses.push("Few technical skills listed.");
    recommendations.push("Add the specific languages, frameworks, and tools you have genuinely used.");
  } else {
    missing_info.push("Technical skills");
  }

  const projectCount = content.projects.length;
  if (projectCount >= 2) {
    score += 15;
    strengths.push(`Highlights ${projectCount} projects.`);
  } else if (projectCount === 1) {
    score += 8;
    recommendations.push("Add at least one more project with measurable outcomes and tech stack.");
  } else {
    missing_info.push("Projects");
  }

  const expCount = content.internships.length + content.work_experience.length;
  if (expCount >= 1) {
    score += 10;
    strengths.push(`Includes ${expCount} internship/experience entry(ies).`);
  } else {
    missing_info.push("Internships or work experience");
  }

  if (content.certifications.length > 0 || content.achievements.length > 0) {
    score += 5;
    strengths.push("Includes certifications or achievements.");
  }

  const allDescriptions = [
    ...content.projects.map((p) => p.description),
    ...content.internships.map((i) => i.description),
    ...content.work_experience.map((w) => w.description),
  ].join(" ");
  const hasMetrics = /\d+\s*(?:%|users|requests|ms|x|hours|students|downloads)/i.test(allDescriptions);
  if (!hasMetrics && allDescriptions.length > 20) {
    weaknesses.push("Project/experience descriptions lack quantifiable impact metrics.");
    recommendations.push("Where true, include concrete numbers (users, latency reduction, accuracy, etc.).");
  }

  const clamped = Math.min(100, Math.max(0, score));
  return {
    overall_score: clamped,
    summary: `Deterministic completeness check scored your resume ${clamped}/100 based on ${strengths.length} strong signals and ${missing_info.length} missing section(s).`,
    clarity_notes:
      content.summary.length > 0
        ? "Summary is present; keep bullets concise and start with active verbs."
        : "Add a crisp summary to orient readers quickly.",
    structure_notes:
      "Standard section hierarchy detected (contact, summary, education, skills, projects, experience).",
    completeness_notes:
      missing_info.length === 0
        ? "All core student resume sections are populated."
        : `Missing sections: ${missing_info.join(", ")}.`,
    relevance_notes:
      content.technical_skills.length > 0
        ? "Tailor your top skills and projects to each target role before applying."
        : "Add role-relevant skills to improve matching accuracy.",
    formatting_feedback:
      "Use consistent date formatting (e.g., May 2026 – Jul 2026) and concise 1–2 line bullets.",
    content_feedback: hasMetrics
      ? "Includes measurable context; verify every figure is accurate."
      : "Add concrete outcomes to project and experience descriptions (only verified figures).",
    strengths,
    weaknesses,
    missing_info,
    recommendations,
  };
}

/**
 * Deterministic local Job Description vs Resume matcher (0 Gemini tokens).
 */
export function matchJobLocally(
  resumeContent: ResumeContent | null,
  profileSkills: string[],
  jobDescription: string
) {
  const jdSkills = extractSkillsFromText(jobDescription);
  const required = Array.from(new Set([...jdSkills.technical, ...jdSkills.soft]));

  const candidateSkillPool = new Set<string>();
  for (const s of profileSkills) candidateSkillPool.add(s.toLowerCase());
  if (resumeContent) {
    for (const s of resumeContent.technical_skills) candidateSkillPool.add(s.toLowerCase());
    for (const s of resumeContent.soft_skills) candidateSkillPool.add(s.toLowerCase());
    const textBlob = [
      resumeContent.summary,
      ...resumeContent.projects.map((p) => `${p.name} ${p.tech_stack} ${p.description}`),
      ...resumeContent.internships.map((i) => `${i.role} ${i.description}`),
      ...resumeContent.work_experience.map((w) => `${w.role} ${w.description}`),
    ].join(" ");
    const inferred = extractSkillsFromText(textBlob);
    for (const s of [...inferred.technical, ...inferred.soft]) {
      candidateSkillPool.add(s.toLowerCase());
    }
  }

  const matching_skills: string[] = [];
  const missing_skills: string[] = [];

  for (const req of required) {
    if (candidateSkillPool.has(req.toLowerCase())) {
      matching_skills.push(req);
    } else {
      missing_skills.push(req);
    }
  }

  const match_score =
    required.length > 0
      ? Math.round((matching_skills.length / required.length) * 100)
      : 0;

  const relevant_experience: string[] = [];
  if (resumeContent) {
    for (const pr of resumeContent.projects) {
      if (matching_skills.some((s) => `${pr.name} ${pr.tech_stack} ${pr.description}`.toLowerCase().includes(s.toLowerCase()))) {
        relevant_experience.push(`Project: ${pr.name}`);
      }
    }
    for (const ex of [...resumeContent.internships, ...resumeContent.work_experience]) {
      relevant_experience.push(`${ex.role || "Experience"} at ${ex.organization}`);
    }
  }

  const degreeMentioned = /\b(b\.?tech|b\.?e\.?|b\.?sc|m\.?tech|m\.?sc|bachelor|master|computer science)\b/i.test(jobDescription);
  const studentHasEdu = Boolean(resumeContent && resumeContent.education.length > 0);
  const qualification_match = degreeMentioned
    ? studentHasEdu
      ? "Your resume includes formal education; confirm your degree matches the posting's requirement."
      : "The job description references a degree; add your education section to your resume."
    : "No specific degree constraint detected in the job description text.";

  const improvement_areas = missing_skills.slice(0, 6).map((s) => `Build demonstrable evidence for ${s}`);
  const recommendations =
    missing_skills.length > 0
      ? [
          `Prioritize adding real hands-on practice with ${missing_skills.slice(0, 3).join(", ")}.`,
          "Highlight matching projects and exact keywords already true in your experience.",
        ]
      : ["Your recorded skills cover all detected keywords in this job description—focus on quantifiable project impact."];

  return {
    match_score,
    required_skills: required,
    matching_skills,
    missing_skills,
    relevant_experience: relevant_experience.slice(0, 8),
    qualification_match,
    improvement_areas,
    recommendations,
    explanation:
      required.length > 0
        ? `Deterministic keyword comparison matched ${matching_skills.length} of ${required.length} detected skills (${match_score}%).`
        : "No standard technical/soft skill keywords were detected automatically in the job description.",
  };
}

/**
 * Deterministic local Skill Gap calculator (0 Gemini tokens).
 */
export function computeSkillGapLocally(
  resumeContent: ResumeContent | null,
  profileSkills: string[],
  targetRole: string,
  catalog: { title: string; skill_tags: string[]; external_url: string }[]
) {
  const matchedMatrix =
    ROLE_SKILL_MATRIX.find((m) => m.match.test(targetRole)) ??
    ROLE_SKILL_MATRIX[ROLE_SKILL_MATRIX.length - 1]!;
  const required_skills = matchedMatrix.skills;

  const explicitSkills = new Set<string>();
  for (const s of profileSkills) explicitSkills.add(s.toLowerCase());
  if (resumeContent) {
    for (const s of resumeContent.technical_skills) explicitSkills.add(s.toLowerCase());
    for (const s of resumeContent.soft_skills) explicitSkills.add(s.toLowerCase());
  }

  // Partially matching = mentioned in project/experience descriptions rather than listed explicitly
  const contextText = resumeContent
    ? [
        resumeContent.summary,
        ...resumeContent.projects.map((p) => `${p.name} ${p.tech_stack} ${p.description}`),
        ...resumeContent.internships.map((i) => i.description),
        ...resumeContent.work_experience.map((w) => w.description),
      ].join(" ").toLowerCase()
    : "";

  const current_skills: string[] = [];
  const partially_matching_skills: string[] = [];
  const skill_gaps: string[] = [];

  for (const req of required_skills) {
    const low = req.toLowerCase();
    if (explicitSkills.has(low)) {
      current_skills.push(req);
    } else if (contextText && contextText.includes(low.split(" ")[0]!)) {
      partially_matching_skills.push(req);
    } else {
      skill_gaps.push(req);
    }
  }

  const gapLower = new Set(skill_gaps.map((g) => g.toLowerCase()));
  const recommended_resources = catalog
    .filter((r) => (r.skill_tags ?? []).some((t) => gapLower.has(t.toLowerCase())))
    .slice(0, 5)
    .map((r) => ({
      title: r.title,
      reason: `Covers missing skills: ${r.skill_tags.filter((t) => gapLower.has(t.toLowerCase())).join(", ")}`,
      url: r.external_url,
    }));

  const improvement_plan = skill_gaps.slice(0, 4).map((skill, idx) =>
    `Step ${idx + 1}: Learn core fundamentals of ${skill} and build one small verified project or module using it.`
  );

  const recommended_projects =
    skill_gaps.length > 0
      ? [
          {
            title: `${targetRole} Practice Project`,
            description: `Build a small, documented end-to-end project demonstrating ${skill_gaps.slice(0, 3).join(", ")}.`,
            skills_practiced: skill_gaps.slice(0, 4),
          },
        ]
      : [];

  return {
    required_skills,
    current_skills,
    partially_matching_skills,
    strengths: current_skills.map((s) => `Verified skill: ${s}`),
    skill_gaps,
    improvement_plan,
    recommended_resources,
    recommended_projects,
  };
}
