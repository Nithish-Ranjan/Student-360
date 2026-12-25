import type {
  ResumeCertificationItem,
  ResumeContent,
  ResumeEducationItem,
  ResumeExperienceItem,
  ResumeProjectItem,
} from "@/types/phase2";

/**
 * Deterministic, zero-token local NLP utilities for STUDENT 360.
 * Runs BEFORE Gemini to extract structured resume fields, score job matches
 * transparently, audit resume completeness, and compute grounded skill gaps
 * even when Gemini is unavailable.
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
  { canonical: "Machine Learning", patterns: [/\bmachine\s+learning\b/i, /(?<![.\w-])ml\b/i], group: "technical" },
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

export const ROLE_SKILL_MATRIX: { label: string; match: RegExp; skills: string[] }[] = [
  {
    label: "Full-Stack Developer",
    match: /full[\s-]?stack/i,
    skills: ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "REST APIs", "SQL", "PostgreSQL", "Git", "Docker", "Testing"],
  },
  {
    label: "Frontend Developer",
    match: /front[\s-]?end|ui\s*engineer|web\s+developer/i,
    skills: ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js", "Tailwind CSS", "REST APIs", "Git", "Testing", "Figma"],
  },
  {
    label: "Backend Developer",
    match: /back[\s-]?end|api\s+engineer/i,
    skills: ["Node.js", "Python", "SQL", "PostgreSQL", "REST APIs", "Redis", "Docker", "Git", "CI/CD", "System Design", "Testing"],
  },
  {
    label: "Data Scientist / ML Engineer",
    match: /data\s+scient|machine\s+learning|\bml\s+engineer\b|\bai\s+engineer\b/i,
    skills: ["Python", "SQL", "Pandas", "NumPy", "Machine Learning", "Deep Learning", "Scikit-learn", "PyTorch", "TensorFlow", "Git", "Docker"],
  },
  {
    label: "Data Analyst",
    match: /data\s+analyst|business\s+analyst/i,
    skills: ["SQL", "Python", "Excel", "Pandas", "Power BI", "Tableau", "Communication", "Problem Solving"],
  },
  {
    label: "DevOps / Cloud Engineer",
    match: /devops|cloud\s+engineer|\bsre\b|site\s+reliability/i,
    skills: ["Linux", "Docker", "Kubernetes", "CI/CD", "AWS", "Git", "Python", "System Design"],
  },
  {
    label: "Software Developer",
    match: /^(?:junior\s+|associate\s+|intern\s+)?(?:software|sde|swe)\b.*(?:dev|eng|intern)?$|\bsde\b|\bswe\b|\bsoftware\s+developer\b|\bsoftware\s+engineer\b/i,
    skills: ["Data Structures & Algorithms", "Git", "SQL", "REST APIs", "TypeScript", "Python", "Testing", "Docker", "System Design"],
  },
];

export const SUPPORTED_ROLE_LABELS = ROLE_SKILL_MATRIX.map((r) => r.label);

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

const DATE_RANGE_RE =
  /(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(20\d{2}|19\d{2})\s*(?:[-–—]|to)\s*((?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(?:20\d{2}|19\d{2})|present|current|expected(?:\s+20\d{2})?)/i;

const DEGREE_RE =
  /\b(b\.?\s?tech|b\.?\s?e\.?|b\.?\s?sc\.?|b\.?\s?a\.?|b\.?\s?com|bca|m\.?\s?tech|m\.?\s?e\.?|m\.?\s?sc\.?|mba|mca|ph\.?\s?d\.?|bachelor(?:'s)?(?:\s+of\s+[a-z\s]+)?|master(?:'s)?(?:\s+of\s+[a-z\s]+)?|associate(?:'s)?|diploma)\b/i;

const BULLET_PREFIX_RE = /^(?:[•●▪▸◦\-*]\s*|\d+\.\s+)/;

function isBulletLine(line: string): boolean {
  return BULLET_PREFIX_RE.test(line);
}

function stripBullet(line: string): string {
  return line.replace(BULLET_PREFIX_RE, "").trim();
}

function isLikelyUnknownHeading(line: string): boolean {
  if (line.length < 3 || line.length > 42) return false;
  if (isBulletLine(line) || /[@]|https?:\/\//i.test(line)) return false;
  if (/\.$/.test(line) && !line.endsWith(":")) return false;
  if (/^(?:languages?|publications?|research|coursework|relevant coursework|references?|volunteer(?:ing)?|interests?|hobbies?|patents?|workshops?|seminars?|conferences?|additional information|miscellaneous|awards\s*&\s*honors?)\s*:?$/i.test(line)) {
    return true;
  }
  const clean = line.replace(/:$/, "").trim();
  const words = clean.split(/\s+/);
  // ALL CAPS short heading (common in PDFs)
  if (words.length <= 4 && clean === clean.toUpperCase() && /[A-Z]{3}/.test(clean) && !/\d{4}/.test(clean)) {
    return true;
  }
  return false;
}

function splitRoleAndOrg(headerLine: string): { role: string; organization: string; location: string } {
  const withoutDates = headerLine.replace(DATE_RANGE_RE, "").replace(/\|\s*$/g, "").trim();
  const atMatch = withoutDates.match(/^(.+?)\s+(?:at|@)\s+(.+)$/i);
  if (atMatch) {
    const orgParts = atMatch[2]!.split(/\s*[,|]\s*/);
    return {
      role: atMatch[1]!.trim(),
      organization: orgParts[0]!.trim(),
      location: orgParts.slice(1).join(", ").trim(),
    };
  }
  const sepParts = withoutDates.split(/\s*(?:\||—|–|\s-\s)\s*/).map((s) => s.trim()).filter(Boolean);
  if (sepParts.length >= 2) {
    const firstLooksLikeRole = /\b(intern|engineer|developer|analyst|assistant|lead|manager|designer|researcher|tutor|associate|architect|scientist|volunteer)\b/i.test(sepParts[0]!);
    if (firstLooksLikeRole) {
      return {
        role: sepParts[0]!,
        organization: sepParts[1]!,
        location: sepParts.slice(2).join(", "),
      };
    }
    return {
      organization: sepParts[0]!,
      role: sepParts[1]!,
      location: sepParts.slice(2).join(", "),
    };
  }
  return { organization: withoutDates, role: "", location: "" };
}

function parseExperienceEntries(lines: string[], defaultRole: string, prefix: string): ResumeExperienceItem[] {
  const entries: ResumeExperienceItem[] = [];
  let current: ResumeExperienceItem | null = null;

  for (const raw of lines) {
    const hasDate = DATE_RANGE_RE.test(raw);
    if (isBulletLine(raw)) {
      const cleaned = stripBullet(raw);
      if (current) {
        current.description = [current.description, cleaned].filter(Boolean).join("\n").slice(0, 2000);
      } else {
        current = {
          id: `${prefix}-${entries.length + 1}`,
          organization: "",
          role: defaultRole,
          location: "",
          start_date: "",
          end_date: "",
          current: false,
          description: cleaned.slice(0, 2000),
        };
        entries.push(current);
      }
      continue;
    }

    const startsNew =
      !current ||
      hasDate ||
      (/\s*(?:\||—|–|\s-\s|\s+at\s+)\s*/i.test(raw) && raw.length <= 140);

    if (startsNew) {
      const dateMatch = raw.match(DATE_RANGE_RE);
      const { role, organization, location } = splitRoleAndOrg(raw);
      const endRaw = dateMatch?.[2] ?? "";
      current = {
        id: `${prefix}-${entries.length + 1}`,
        organization: organization.slice(0, 160),
        role: (role || defaultRole).slice(0, 140),
        location: location.slice(0, 120),
        start_date: dateMatch?.[0]?.split(/\s*(?:[-–—]|to)\s*/i)[0]?.trim().slice(0, 40) ?? "",
        end_date: /present|current/i.test(endRaw) ? "Present" : endRaw.slice(0, 40),
        current: /present|current/i.test(endRaw),
        description: "",
      };
      entries.push(current);
    } else if (current) {
      current.description = [current.description, raw].filter(Boolean).join(" ").slice(0, 2000);
    }
  }

  return entries.slice(0, 15);
}

function parseEducationEntries(lines: string[]): ResumeEducationItem[] {
  const entries: ResumeEducationItem[] = [];
  let current: ResumeEducationItem | null = null;

  for (const raw of lines) {
    if (isBulletLine(raw) && current) {
      current.highlights = [current.highlights, stripBullet(raw)].filter(Boolean).join("\n").slice(0, 1000);
      continue;
    }
    const gpaMatch = raw.match(/(?:gpa|cgpa|percentage|score)[:\s]*([0-9]+(?:\.[0-9]+)?(?:\s*\/\s*[0-9]+(?:\.[0-9]+)?|\s*%)?)/i);
    const dateMatch = raw.match(DATE_RANGE_RE);
    const degreeMatch = raw.match(DEGREE_RE);

    // Continuation line for the same degree (e.g., institution on line 1, degree/GPA on line 2)
    if (
      current &&
      ((degreeMatch && !current.degree) || (gpaMatch && !current.gpa) || (dateMatch && !current.start_date)) &&
      !/\b(university|institute|college|school|academy|nit|iit|iiit|bits)\b/i.test(raw)
    ) {
      if (degreeMatch && !current.degree) {
        current.degree = degreeMatch[0].trim().slice(0, 140);
        const afterDeg = raw.slice((degreeMatch.index ?? 0) + degreeMatch[0].length).replace(/^[,\s\-–|in]+/i, "").trim();
        const fieldPart = afterDeg.split(/[|,;]|gpa|cgpa|\b20\d{2}\b/i)[0]?.trim() ?? "";
        if (fieldPart && !current.field) current.field = fieldPart.slice(0, 140);
      }
      if (gpaMatch && !current.gpa) current.gpa = gpaMatch[1]!.trim().slice(0, 40);
      if (dateMatch && !current.start_date) {
        current.start_date = dateMatch[0].split(/\s*(?:[-–—]|to)\s*/i)[0]?.trim().slice(0, 40) ?? "";
        current.end_date = (dateMatch[2] ?? "").trim().slice(0, 40);
      }
      continue;
    }

    if (current && raw.length > 120) {
      current.highlights = [current.highlights, raw].filter(Boolean).join(" ").slice(0, 1000);
      continue;
    }

    const parts = raw.split(/\s*(?:\||,|—|–)\s*/).map((s) => s.trim()).filter(Boolean);
    let institution = parts[0] ?? raw;
    const degree = degreeMatch?.[0]?.trim() ?? "";
    let field = "";

    if (degreeMatch) {
      const degPart = parts.find((p) => DEGREE_RE.test(p)) ?? "";
      const instPart = parts.find((p) => !DEGREE_RE.test(p) && !DATE_RANGE_RE.test(p) && !/gpa|cgpa/i.test(p));
      if (instPart) institution = instPart;
      if (degPart) {
        const after = degPart.replace(DEGREE_RE, "").replace(/^[,\s\-–|in]+/i, "").trim();
        field = after.slice(0, 140);
      }
    }

    current = {
      id: `edu-${entries.length + 1}`,
      institution: institution.slice(0, 160),
      degree: degree.slice(0, 140),
      field,
      start_date: dateMatch ? dateMatch[0].split(/\s*(?:[-–—]|to)\s*/i)[0]?.trim().slice(0, 40) ?? "" : "",
      end_date: dateMatch ? (dateMatch[2] ?? "").trim().slice(0, 40) : "",
      gpa: gpaMatch?.[1]?.trim().slice(0, 40) ?? "",
      highlights: "",
    };
    entries.push(current);
  }

  return entries.slice(0, 15);
}

function parseProjectEntries(lines: string[]): ResumeProjectItem[] {
  const entries: ResumeProjectItem[] = [];
  let current: ResumeProjectItem | null = null;

  for (const raw of lines) {
    const urlMatch = raw.match(/https?:\/\/[^\s|,)]+/i);
    if (isBulletLine(raw)) {
      const cleaned = stripBullet(raw);
      if (current) {
        current.description = [current.description, cleaned].filter(Boolean).join("\n").slice(0, 2000);
        if (urlMatch && !current.url) current.url = urlMatch[0].slice(0, 400);
      } else {
        current = {
          id: `proj-${entries.length + 1}`,
          name: cleaned.split(/[:\-–]/)[0]?.trim().slice(0, 160) || "Project",
          role: "",
          tech_stack: "",
          url: urlMatch?.[0]?.slice(0, 400) ?? "",
          start_date: "",
          end_date: "",
          description: cleaned.slice(0, 2000),
        };
        entries.push(current);
      }
      continue;
    }

    const techLabelMatch = raw.match(/^(?:tech(?:nologies)?(?:\s*stack)?|stack|built with)[:\s]+(.+)$/i);
    if (techLabelMatch && current) {
      current.tech_stack = techLabelMatch[1]!.trim().slice(0, 300);
      continue;
    }

    const dateMatch = raw.match(DATE_RANGE_RE);
    const hasSeparator = /\s*(?:\||—|–|\s-\s|:)\s*/.test(raw);
    const startsNew = !current || hasSeparator || dateMatch !== null || raw.length <= 75;

    if (startsNew) {
      const withoutUrl = raw.replace(/https?:\/\/[^\s|,)]+/i, "").trim();
      const [head, ...rest] = withoutUrl.split(/\s*(?:\||—|–|\s-\s|:)\s*/);
      const restText = rest.join(" — ").trim();
      const inferredSkills = extractSkillsFromText(restText).technical;
      current = {
        id: `proj-${entries.length + 1}`,
        name: (head ?? withoutUrl).replace(DATE_RANGE_RE, "").trim().slice(0, 160),
        role: "",
        tech_stack: inferredSkills.length > 0 ? inferredSkills.join(", ").slice(0, 300) : "",
        url: urlMatch?.[0]?.slice(0, 400) ?? "",
        start_date: dateMatch ? dateMatch[0].split(/\s*(?:[-–—]|to)\s*/i)[0]?.trim().slice(0, 40) ?? "" : "",
        end_date: dateMatch ? (dateMatch[2] ?? "").trim().slice(0, 40) : "",
        description: restText.slice(0, 2000),
      };
      entries.push(current);
    } else if (current) {
      current.description = [current.description, raw].filter(Boolean).join(" ").slice(0, 2000);
      if (urlMatch && !current.url) current.url = urlMatch[0].slice(0, 400);
    }
  }

  return entries.slice(0, 20);
}

function parseCertificationEntries(lines: string[]): ResumeCertificationItem[] {
  const certs: ResumeCertificationItem[] = [];
  for (const raw of lines) {
    const line = stripBullet(raw);
    if (!line) continue;
    const urlMatch = line.match(/https?:\/\/[^\s|,)]+/i);
    const yearMatch = line.match(/\b(20\d{2}|19\d{2})\b/);
    const clean = line.replace(/https?:\/\/[^\s|,)]+/i, "").trim();
    const parts = clean.split(/\s*(?:\||—|–|\s-\s)\s*/).map((s) => s.trim()).filter(Boolean);
    certs.push({
      id: `cert-${certs.length + 1}`,
      name: (parts[0] ?? clean).slice(0, 160),
      issuer: (parts[1] ?? "").replace(/\b20\d{2}\b/, "").trim().slice(0, 140),
      date: (parts[2] ?? yearMatch?.[0] ?? "").trim().slice(0, 40),
      url: urlMatch?.[0]?.slice(0, 400) ?? "",
    });
  }
  return certs.slice(0, 25);
}

/**
 * Deterministic local resume text parser. Runs with 0 Gemini API calls!
 * Preserves multi-line bullets, varied headings, and unrecognized sections.
 */
export function parseResumeTextLocally(
  rawText: string,
  fileName: string
): {
  title: string;
  content: ResumeContent;
  missing_fields: string[];
  uncertain_fields: string[];
  preserved_other_sections: string[];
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
  const portfolioMatch = rawText.match(
    /https?:\/\/(?!(?:www\.)?(?:linkedin|github)\.com\b)[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s|,)]*)?/i
  );

  const headingMap: { key: string; re: RegExp }[] = [
    { key: "summary", re: /^(?:professional\s+|career\s+|executive\s+)?(?:summary|objective|profile|about(?:\s+me)?)\s*:?\s*/i },
    { key: "education", re: /^(?:education|academic\s+background|academics|qualifications?)\s*:?\s*/i },
    { key: "skills", re: /^(?:technical\s+|core\s+|key\s+)?(?:skills?|competencies|technologies|tech\s+stack|tools\s*(?:&|and)\s*technologies)\s*:?\s*/i },
    { key: "projects", re: /^(?:selected\s+|key\s+|academic\s+|personal\s+|major\s+)?projects?\s*:?\s*/i },
    { key: "internships", re: /^(?:internships?|industrial\s+training|summer\s+training)\s*:?\s*/i },
    { key: "experience", re: /^(?:work\s+|professional\s+|relevant\s+|technical\s+|industry\s+|research\s+|employment\s+)?(?:experience|history)\s*:?\s*/i },
    { key: "certifications", re: /^(?:certifications?|licenses?\s*(?:&|and)\s*certifications?|online\s+courses|courses\s*(?:&|and)\s*certifications?)\s*:?\s*/i },
    { key: "achievements", re: /^(?:achievements?|awards?|honors?|honours?|accomplishments?|recognition)\s*:?\s*/i },
    { key: "extracurriculars", re: /^(?:extracurriculars?|co-?curriculars?|activities|volunteering|positions?\s+of\s+responsibility|clubs?|leadership\s+activities)\s*:?\s*/i },
  ];

  // Recognize full-line headings (not prose sentences mentioning a word like "Experience")
  function matchHeading(line: string): { key: string; inlineRest: string } | null {
    for (const h of headingMap) {
      const m = line.match(h.re);
      if (!m) continue;
      const rest = line.slice(m[0].length).trim();
      // Accept if heading stands alone OR ends with ":" OR is very short inline list (like "Skills: Python, SQL")
      if (rest.length === 0 || /:$/.test(m[0].trim()) || (h.key === "skills" && rest.includes(","))) {
        return { key: h.key, inlineRest: rest };
      }
    }
    return null;
  }

  let guessedName = "";
  let guessedHeadline = "";
  let guessedLocation = "";
  const sections: Record<string, string[]> = {};
  const otherSections: Record<string, string[]> = {};
  let currentKey = "";
  let currentOtherLabel = "";
  let headerEnded = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const matched = matchHeading(line);
    if (matched) {
      headerEnded = true;
      currentKey = matched.key;
      currentOtherLabel = "";
      sections[currentKey] = sections[currentKey] ?? [];
      if (matched.inlineRest) sections[currentKey]!.push(matched.inlineRest);
      continue;
    }

    if (headerEnded && isLikelyUnknownHeading(line)) {
      currentKey = "__other__";
      currentOtherLabel = line.replace(/:$/, "").trim();
      otherSections[currentOtherLabel] = otherSections[currentOtherLabel] ?? [];
      continue;
    }

    if (!headerEnded) {
      // Header zone before first section heading
      if (
        !guessedName &&
        line.length >= 2 &&
        line.length <= 60 &&
        !line.includes("@") &&
        !/^https?:\/\//i.test(line) &&
        !/^(resume|curriculum vitae|cv)$/i.test(line)
      ) {
        guessedName = line.split(/[|•—–]/)[0]!.trim();
        continue;
      }
      if (
        !guessedHeadline &&
        guessedName &&
        !line.includes("@") &&
        !phoneMatch?.includes(line) &&
        !/^https?:\/\//i.test(line) &&
        line.length >= 8 &&
        line.length <= 120 &&
        !/(?:,|india|usa|uk|remote)/i.test(line)
      ) {
        guessedHeadline = line;
        continue;
      }
      if (!guessedLocation && /,\s*[A-Za-z\s]{2,25}$/.test(line) && !line.includes("@") && line.length <= 80) {
        guessedLocation = line.split("|").find((p) => /,/.test(p) && !p.includes("@") && !/\d{5,}/.test(p))?.trim() ?? "";
      }
      continue;
    }

    if (currentKey === "__other__" && currentOtherLabel) {
      otherSections[currentOtherLabel]!.push(stripBullet(line));
    } else if (currentKey) {
      sections[currentKey] = sections[currentKey] ?? [];
      sections[currentKey]!.push(line);
    }
  }

  const hasDedicatedSkillsSection = Boolean(sections.skills && sections.skills.length > 0);
  const skillsSourceText = hasDedicatedSkillsSection ? sections.skills!.join("\n") : rawText;
  const skillsFound = extractSkillsFromText(skillsSourceText);
  const extraSkills: string[] = [];
  if (hasDedicatedSkillsSection) {
    for (const ln of sections.skills!) {
      const cleanedLine = ln.replace(/^[a-zA-Z\s/&]+:\s*/, "");
      for (const token of cleanedLine.split(/[,;|•]/)) {
        const clean = token.replace(/^[\-\s:*]+/, "").trim();
        if (clean.length >= 2 && clean.length <= 40 && clean.split(/\s+/).length <= 4) {
          if (
            !skillsFound.technical.some((s) => s.toLowerCase() === clean.toLowerCase()) &&
            !skillsFound.soft.some((s) => s.toLowerCase() === clean.toLowerCase())
          ) {
            extraSkills.push(clean);
          }
        }
      }
    }
  }

  const education = parseEducationEntries(sections.education ?? []);
  const projects = parseProjectEntries(sections.projects ?? []);
  const internships = parseExperienceEntries(sections.internships ?? [], "Intern", "int");
  const work_experience = parseExperienceEntries(sections.experience ?? [], "", "exp");
  const certifications = parseCertificationEntries(sections.certifications ?? []);
  const achievements = (sections.achievements ?? []).map(stripBullet).filter(Boolean).slice(0, 25);

  const extracurriculars = (sections.extracurriculars ?? []).map(stripBullet).filter(Boolean);
  const preservedOtherLabels: string[] = [];
  for (const [label, vals] of Object.entries(otherSections)) {
    const nonEmpty = vals.filter(Boolean);
    if (nonEmpty.length === 0) continue;
    preservedOtherLabels.push(label);
    extracurriculars.push(`[${label}] ${nonEmpty.join(" · ")}`.slice(0, 300));
  }

  const content: ResumeContent = {
    personal: {
      full_name: guessedName.slice(0, 120),
      email: emailMatch?.[0]?.slice(0, 180) ?? "",
      phone: phoneMatch?.[0]?.trim().slice(0, 40) ?? "",
      location: guessedLocation.slice(0, 120),
      linkedin_url: linkedinMatch?.[0]?.slice(0, 300) ?? "",
      github_url: githubMatch?.[0]?.slice(0, 300) ?? "",
      portfolio_url: portfolioMatch?.[0]?.slice(0, 300) ?? "",
      headline: guessedHeadline.slice(0, 180),
    },
    summary: (sections.summary ?? []).map(stripBullet).join(" ").slice(0, 2000),
    education,
    technical_skills: Array.from(new Set([...skillsFound.technical, ...extraSkills])).slice(0, 60),
    soft_skills: skillsFound.soft.slice(0, 40),
    projects,
    internships,
    work_experience,
    certifications,
    achievements,
    extracurriculars: extracurriculars.slice(0, 25),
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
  if (!hasDedicatedSkillsSection && content.technical_skills.length > 0) {
    uncertain.push("No dedicated Skills heading found—skills were inferred from resume prose. Please review.");
  }
  if (education.some((e) => !e.degree || !e.institution)) {
    uncertain.push("Please confirm degree, field, and institution for each education entry.");
  }
  if (work_experience.some((e) => !e.role || !e.organization) || internships.some((e) => !e.organization)) {
    uncertain.push("Please verify organization names, roles, and dates for experience entries.");
  }
  if (preservedOtherLabels.length > 0) {
    uncertain.push(
      `Additional section(s) preserved under Extracurriculars for review: ${preservedOtherLabels.join(", ")}.`
    );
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
    preserved_other_sections: preservedOtherLabels,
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
      "Standard section hierarchy evaluated (contact, summary, education, skills, projects, experience).",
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

export interface JobMatchScoreBreakdown {
  has_recognizable_requirements: boolean;
  skill_coverage_score: number | null;
  experience_relevance_score: number | null;
  qualification_evidence_score: number | null;
  weights: {
    skill_coverage: number;
    experience_relevance: number;
    qualification_evidence: number;
  };
  formula_summary: string;
}

/**
 * Deterministic, explainable Job Description vs Resume matcher (0 Gemini tokens).
 * Separates:
 *   1. Skill coverage (explicit profile/resume skills + verified inferred skills)
 *   2. Experience relevance (projects/internships/work entries referencing JD skills)
 *   3. Qualification evidence (keyword presence only — NEVER falsely marked verified!)
 */
export function matchJobLocally(
  resumeContent: ResumeContent | null,
  profileSkills: string[],
  jobDescription: string
) {
  const jdSkills = extractSkillsFromText(jobDescription);
  const required = Array.from(new Set([...jdSkills.technical, ...jdSkills.soft]));

  const explicitPool = new Set<string>();
  const evidencePool = new Set<string>();
  for (const s of profileSkills) explicitPool.add(s.toLowerCase());

  let expBlob = "";
  if (resumeContent) {
    for (const s of resumeContent.technical_skills) explicitPool.add(s.toLowerCase());
    for (const s of resumeContent.soft_skills) explicitPool.add(s.toLowerCase());
    expBlob = [
      ...resumeContent.projects.map((p) => `${p.name} ${p.tech_stack} ${p.description}`),
      ...resumeContent.internships.map((i) => `${i.role} ${i.organization} ${i.description}`),
      ...resumeContent.work_experience.map((w) => `${w.role} ${w.organization} ${w.description}`),
    ].join(" ");
    const inferred = extractSkillsFromText(expBlob);
    for (const s of [...inferred.technical, ...inferred.soft]) {
      evidencePool.add(s.toLowerCase());
    }
  }

  const combinedPool = new Set<string>([...explicitPool, ...evidencePool]);
  const matching_skills: string[] = [];
  const missing_skills: string[] = [];

  for (const req of required) {
    if (combinedPool.has(req.toLowerCase())) matching_skills.push(req);
    else missing_skills.push(req);
  }

  const degreeMentioned = /\b(b\.?\s?tech|b\.?\s?e\.?|b\.?\s?sc|m\.?\s?tech|m\.?\s?sc|bachelor|master|ph\.?\s?d|diploma|computer science)\b/i.test(jobDescription);
  const studentHasEdu = Boolean(resumeContent && resumeContent.education.length > 0);
  const eduText = resumeContent
    ? resumeContent.education.map((e) => `${e.degree} ${e.field} ${e.institution}`).join(" ")
    : "";
  const hasDegreeKeywordMatch =
    studentHasEdu &&
    degreeMentioned &&
    (DEGREE_RE.test(eduText) || /computer science|engineering|information technology/i.test(eduText));

  const qualification_match = degreeMentioned
    ? hasDegreeKeywordMatch
      ? "Education keyword detected on your resume (not externally verified — confirm your degree and graduation year match the posting)."
      : studentHasEdu
      ? "You have an education entry listed, though no matching degree keyword was detected automatically. Please verify manually."
      : "The job description references a degree requirement, and no education section was found on your resume."
    : "No explicit degree requirement detected in the job description text.";

  if (required.length === 0) {
    const score_breakdown: JobMatchScoreBreakdown = {
      has_recognizable_requirements: false,
      skill_coverage_score: null,
      experience_relevance_score: null,
      qualification_evidence_score: null,
      weights: { skill_coverage: 0, experience_relevance: 0, qualification_evidence: 0 },
      formula_summary: "No recognizable skill requirements were detected in the job description; a numeric percentage cannot be calculated reliably.",
    };
    return {
      match_score: 0,
      has_recognizable_requirements: false,
      score_breakdown,
      required_skills: [] as string[],
      matching_skills: [] as string[],
      missing_skills: [] as string[],
      relevant_experience: [] as string[],
      qualification_match,
      improvement_areas: ["Paste a more detailed job description containing specific technical or soft skill requirements."],
      recommendations: [
        "Include the posting's Requirements / Qualifications section so matching can evaluate concrete skills and experience.",
      ],
      explanation: score_breakdown.formula_summary,
    };
  }

  // 1. Skill coverage
  const skillCoverage = Math.round((matching_skills.length / required.length) * 100);

  // 2. Experience relevance (evidence inside projects, internships, work entries)
  const skillsEvidencedInWork = required.filter((req) => evidencePool.has(req.toLowerCase()));
  const relevant_experience: string[] = [];
  if (resumeContent) {
    for (const pr of resumeContent.projects) {
      const text = `${pr.name} ${pr.tech_stack} ${pr.description}`;
      const matchedInProj = extractSkillsFromText(text);
      const hits = [...matchedInProj.technical, ...matchedInProj.soft].filter((s) =>
        required.some((r) => r.toLowerCase() === s.toLowerCase())
      );
      if (hits.length > 0) {
        relevant_experience.push(`Project: ${pr.name} (${hits.join(", ")})`);
      }
    }
    for (const ex of [...resumeContent.internships, ...resumeContent.work_experience]) {
      const text = `${ex.role} ${ex.organization} ${ex.description}`;
      const matchedInEx = extractSkillsFromText(text);
      const hits = [...matchedInEx.technical, ...matchedInEx.soft].filter((s) =>
        required.some((r) => r.toLowerCase() === s.toLowerCase())
      );
      if (hits.length > 0) {
        relevant_experience.push(`${ex.role || "Experience"} at ${ex.organization} (${hits.join(", ")})`);
      }
    }
  }
  const experienceRelevance = Math.round((skillsEvidencedInWork.length / required.length) * 100);

  // 3. Qualification evidence (keyword presence only — NOT verification)
  const qualificationScore: number | null = degreeMentioned
    ? hasDegreeKeywordMatch
      ? 100
      : studentHasEdu
      ? 50
      : 0
    : null;

  const weights =
    qualificationScore !== null
      ? { skill_coverage: 0.65, experience_relevance: 0.25, qualification_evidence: 0.1 }
      : { skill_coverage: 0.72, experience_relevance: 0.28, qualification_evidence: 0 };

  const weightedScore = Math.round(
    skillCoverage * weights.skill_coverage +
      experienceRelevance * weights.experience_relevance +
      (qualificationScore ?? 0) * weights.qualification_evidence
  );

  const formulaParts = [
    `Skill coverage (${Math.round(weights.skill_coverage * 100)}%): ${matching_skills.length}/${required.length} (${skillCoverage}%)`,
    `Experience relevance (${Math.round(weights.experience_relevance * 100)}%): ${skillsEvidencedInWork.length}/${required.length} evidenced in projects/experience (${experienceRelevance}%)`,
  ];
  if (qualificationScore !== null) {
    formulaParts.push(
      `Qualification evidence (10%): ${qualificationScore}% (keyword check only, not externally verified)`
    );
  }
  const formula_summary = `Weighted score ${weightedScore}% = ${formulaParts.join(" · ")}.`;

  const score_breakdown: JobMatchScoreBreakdown = {
    has_recognizable_requirements: true,
    skill_coverage_score: skillCoverage,
    experience_relevance_score: experienceRelevance,
    qualification_evidence_score: qualificationScore,
    weights,
    formula_summary,
  };

  const improvement_areas = missing_skills.slice(0, 6).map((s) => `Add demonstrable evidence for ${s}`);
  const recommendations =
    missing_skills.length > 0
      ? [
          `Prioritize hands-on practice with missing requirement(s): ${missing_skills.slice(0, 3).join(", ")}.`,
          skillsEvidencedInWork.length < matching_skills.length
            ? "Some matching skills are listed only in your skills section—add project or internship descriptions demonstrating them."
            : "Keep highlighting concrete outcomes for the matching projects already shown on your resume.",
        ]
      : [
          "All detected skill keywords are covered. Strengthen your application with specific, truthful project outcomes.",
        ];

  return {
    match_score: Math.min(100, Math.max(0, weightedScore)),
    has_recognizable_requirements: true,
    score_breakdown,
    required_skills: required,
    matching_skills,
    missing_skills,
    relevant_experience: relevant_experience.slice(0, 10),
    qualification_match,
    improvement_areas,
    recommendations,
    explanation: formula_summary,
  };
}

/**
 * Deterministic local Skill Gap calculator (0 Gemini tokens).
 * - NEVER silently assigns a generic Software Developer matrix for unknown roles!
 * - Derives requirements from a supplied job description when available.
 * - Uses exact taxonomy matching (not substring prefix matching) to separate
 *   explicitly listed skills from skills merely mentioned in project descriptions.
 */
export function computeSkillGapLocally(
  resumeContent: ResumeContent | null,
  profileSkills: string[],
  targetRole: string,
  catalog: { title: string; skill_tags: string[]; external_url: string }[],
  jobDescription?: string | null
) {
  let required_skills: string[] = [];
  let requirement_source: "role_matrix" | "job_description" | "none" = "none";
  let matched_role: string | null = null;

  const jdText = jobDescription?.trim() ?? "";
  if (jdText.length >= 20) {
    const jdExtracted = extractSkillsFromText(jdText);
    const derived = Array.from(new Set([...jdExtracted.technical, ...jdExtracted.soft]));
    if (derived.length > 0) {
      required_skills = derived;
      requirement_source = "job_description";
      matched_role = targetRole.trim() || "Provided Job Description";
    }
  }

  if (required_skills.length === 0) {
    const matchedMatrix = ROLE_SKILL_MATRIX.find((m) => m.match.test(targetRole));
    if (matchedMatrix) {
      required_skills = matchedMatrix.skills;
      requirement_source = "role_matrix";
      matched_role = matchedMatrix.label;
    }
  }

  if (required_skills.length === 0) {
    return {
      needs_clarification: true,
      clarification_reason: `I don't have a built-in skill matrix for "${targetRole}". Please choose a closer role (${SUPPORTED_ROLE_LABELS.join(", ")}) or paste a job description so I can derive real requirements without guessing.`,
      requirement_source: "none" as const,
      matched_role: null,
      required_skills: [] as string[],
      current_skills: [] as string[],
      partially_matching_skills: [] as string[],
      strengths: [] as string[],
      skill_gaps: [] as string[],
      improvement_plan: [] as string[],
      recommended_resources: [] as { title: string; reason: string; url: string }[],
      recommended_projects: [] as { title: string; description: string; skills_practiced: string[] }[],
    };
  }

  const explicitSkills = new Set<string>();
  for (const s of profileSkills) explicitSkills.add(s.toLowerCase());
  if (resumeContent) {
    for (const s of resumeContent.technical_skills) explicitSkills.add(s.toLowerCase());
    for (const s of resumeContent.soft_skills) explicitSkills.add(s.toLowerCase());
  }

  // Extract skills mentioned ONLY inside descriptions/projects/experience (exact taxonomy matching!)
  const descriptionBlob = resumeContent
    ? [
        resumeContent.summary,
        ...resumeContent.projects.map((p) => `${p.name} ${p.tech_stack} ${p.description}`),
        ...resumeContent.internships.map((i) => `${i.role} ${i.description}`),
        ...resumeContent.work_experience.map((w) => `${w.role} ${w.description}`),
      ].join(" ")
    : "";
  const descriptionExtracted = extractSkillsFromText(descriptionBlob);
  const mentionedOnlyPool = new Set<string>(
    [...descriptionExtracted.technical, ...descriptionExtracted.soft].map((s) => s.toLowerCase())
  );

  const current_skills: string[] = [];
  const partially_matching_skills: string[] = [];
  const skill_gaps: string[] = [];

  for (const req of required_skills) {
    const low = req.toLowerCase();
    if (explicitSkills.has(low)) {
      current_skills.push(req);
    } else if (mentionedOnlyPool.has(low)) {
      partially_matching_skills.push(req);
    } else {
      skill_gaps.push(req);
    }
  }

  const gapLower = new Set(skill_gaps.map((g) => g.toLowerCase()));
  const recommended_resources = catalog
    .map((r) => {
      const matchedGaps = (r.skill_tags ?? []).filter((t) => gapLower.has(t.toLowerCase()));
      return { resource: r, matchedGaps };
    })
    .filter((item) => item.matchedGaps.length > 0)
    .slice(0, 6)
    .map(({ resource, matchedGaps }) => ({
      title: resource.title,
      reason: `Addresses missing requirement(s): ${matchedGaps.join(", ")}`,
      url: resource.external_url,
    }));

  const improvement_plan: string[] = [];
  for (const partial of partially_matching_skills.slice(0, 2)) {
    improvement_plan.push(
      `[Confirm & list] ${partial} appears in your project/experience text—if proficient, add it explicitly to your Skills section.`
    );
  }
  skill_gaps.slice(0, 4).forEach((skill, idx) => {
    const matchingRes = recommended_resources.find((r) =>
      r.reason.toLowerCase().includes(skill.toLowerCase())
    );
    improvement_plan.push(
      `Step ${idx + 1} (${skill}): Build foundational hands-on practice with ${skill}${matchingRes ? ` using "${matchingRes.title}"` : ""} and document one small project demonstrating it.`
    );
  });

  const recommended_projects =
    skill_gaps.length > 0
      ? [
          {
            title: `${matched_role} Gap-Closing Project`,
            description: `Build a small, documented end-to-end project focused specifically on missing requirement(s): ${skill_gaps.slice(0, 3).join(", ")}.`,
            skills_practiced: skill_gaps.slice(0, 4),
          },
        ]
      : [];

  return {
    needs_clarification: false,
    clarification_reason: null,
    requirement_source,
    matched_role,
    required_skills,
    current_skills,
    partially_matching_skills,
    strengths: current_skills.map((s) => `Explicitly listed skill: ${s}`),
    skill_gaps,
    improvement_plan,
    recommended_resources,
    recommended_projects,
  };
}
