import { z } from "zod";

const optStr = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) => v === null || /^https?:\/\/.+/i.test(v),
    "URL must start with http:// or https://"
  );

const optDate = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
    .optional()
    .nullable()
);

// --- RESUME & CAREER ---
export const resumePersonalSchema = z.object({
  full_name: z.string().trim().max(120).default(""),
  email: z.string().trim().max(180).default(""),
  phone: z.string().trim().max(40).default(""),
  location: z.string().trim().max(120).default(""),
  linkedin_url: z.string().trim().max(300).default(""),
  github_url: z.string().trim().max(300).default(""),
  portfolio_url: z.string().trim().max(300).default(""),
  headline: z.string().trim().max(180).default(""),
});

export const resumeEducationItemSchema = z.object({
  id: z.string().min(1).max(80),
  institution: z.string().trim().max(160).default(""),
  degree: z.string().trim().max(140).default(""),
  field: z.string().trim().max(140).default(""),
  start_date: z.string().trim().max(40).default(""),
  end_date: z.string().trim().max(40).default(""),
  gpa: z.string().trim().max(40).default(""),
  highlights: z.string().trim().max(1000).default(""),
});

export const resumeProjectItemSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().max(160).default(""),
  role: z.string().trim().max(120).default(""),
  tech_stack: z.string().trim().max(300).default(""),
  url: z.string().trim().max(400).default(""),
  start_date: z.string().trim().max(40).default(""),
  end_date: z.string().trim().max(40).default(""),
  description: z.string().trim().max(2000).default(""),
});

export const resumeExperienceItemSchema = z.object({
  id: z.string().min(1).max(80),
  organization: z.string().trim().max(160).default(""),
  role: z.string().trim().max(140).default(""),
  location: z.string().trim().max(120).default(""),
  start_date: z.string().trim().max(40).default(""),
  end_date: z.string().trim().max(40).default(""),
  current: z.boolean().default(false),
  description: z.string().trim().max(2000).default(""),
});

export const resumeCertificationItemSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().max(160).default(""),
  issuer: z.string().trim().max(140).default(""),
  date: z.string().trim().max(40).default(""),
  url: z.string().trim().max(400).default(""),
});

export const resumeContentSchema = z.object({
  personal: resumePersonalSchema.default({}),
  summary: z.string().trim().max(2000).default(""),
  education: z.array(resumeEducationItemSchema).max(15).default([]),
  technical_skills: z.array(z.string().trim().min(1).max(60)).max(60).default([]),
  soft_skills: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  projects: z.array(resumeProjectItemSchema).max(20).default([]),
  internships: z.array(resumeExperienceItemSchema).max(15).default([]),
  work_experience: z.array(resumeExperienceItemSchema).max(15).default([]),
  certifications: z.array(resumeCertificationItemSchema).max(25).default([]),
  achievements: z.array(z.string().trim().min(1).max(300)).max(25).default([]),
  extracurriculars: z.array(z.string().trim().min(1).max(300)).max(25).default([]),
});

export const resumeCreateSchema = z.object({
  title: z.string().trim().min(1, "Resume title is required.").max(140),
  template: z
    .enum(["classic_editorial", "modern_minimal", "compact_technical"])
    .default("classic_editorial"),
  is_primary: z.boolean().optional(),
  content: resumeContentSchema.optional(),
  source_file_path: optStr(500),
  source_file_name: optStr(240),
  source_file_mime: optStr(160),
  source_file_hash: optStr(128),
  extraction_status: z.enum(["manual", "extracted", "reviewed"]).optional(),
});

export const resumeUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(140).optional(),
    template: z
      .enum(["classic_editorial", "modern_minimal", "compact_technical"])
      .optional(),
    is_primary: z.boolean().optional(),
    content: resumeContentSchema.optional(),
  })
  .refine((o) => Object.keys(o).length > 0, {
    message: "Provide at least one resume field to update.",
  });

export const jobMatchRequestSchema = z.object({
  resume_id: z.string().uuid().optional().nullable(),
  job_title: optStr(160),
  company_name: optStr(160),
  job_description: z
    .string()
    .trim()
    .min(20, "Paste at least 20 characters of a job description.")
    .max(15000),
});

export const skillGapRequestSchema = z.object({
  resume_id: z.string().uuid().optional().nullable(),
  target_role: z
    .string()
    .trim()
    .min(2, "Enter a target career or job role.")
    .max(160),
  job_description: z
    .string()
    .trim()
    .max(15000)
    .optional()
    .nullable(),
});

// --- LEARNING HUB ---
export const learningResourceCreateSchema = z.object({
  title: z.string().trim().min(2, "Resource title is required.").max(180),
  provider: z.string().trim().min(2, "Provider name is required.").max(100),
  description: optStr(1000),
  category: z.string().trim().min(2).max(80).default("General"),
  skill_tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  resource_type: z
    .enum(["course", "documentation", "roadmap", "tutorial", "book", "video"])
    .default("course"),
  external_url: z
    .string()
    .trim()
    .url("Please enter a valid http/https URL.")
    .refine((u) => /^https?:\/\//i.test(u), "URL must start with http:// or https://"),
  estimated_hours: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).max(2000).nullable().optional()
  ),
});

export const learningPathCreateSchema = z.object({
  title: z.string().trim().min(2, "Path title is required.").max(160),
  target_role: optStr(140),
  description: optStr(1000),
});

export const learningPathUpdateSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  target_role: optStr(140),
  description: optStr(1000),
  status: z.enum(["active", "completed", "archived"]).optional(),
});

export const learningProgressCreateSchema = z.object({
  path_id: z.string().uuid().optional().nullable(),
  resource_id: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(1, "Title is required.").max(180),
  topic: optStr(120),
  provider: optStr(100),
  external_url: optUrl,
  is_bookmarked: z.boolean().default(false),
  status: z.enum(["planned", "in_progress", "completed"]).default("planned"),
  progress_percent: z.coerce.number().int().min(0).max(100).default(0),
  notes: optStr(2000),
  target_date: optDate,
});

export const learningProgressUpdateSchema = z.object({
  path_id: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(1).max(180).optional(),
  topic: optStr(120),
  is_bookmarked: z.boolean().optional(),
  status: z.enum(["planned", "in_progress", "completed"]).optional(),
  progress_percent: z.coerce.number().int().min(0).max(100).optional(),
  notes: optStr(2000),
  target_date: optDate,
});

export const learningGoalCreateSchema = z.object({
  title: z.string().trim().min(2, "Goal title is required.").max(180),
  target_skill: optStr(100),
  target_date: optDate,
});

export const learningGoalUpdateSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  target_skill: optStr(100),
  target_date: optDate,
  status: z.enum(["active", "completed"]).optional(),
});

// --- PROJECTS & PORTFOLIO ---
export const projectCreateSchema = z
  .object({
    title: z.string().trim().min(1, "Project title is required.").max(160),
    short_summary: optStr(400),
    description: optStr(4000),
    category: z.string().trim().min(1).max(80).default("Web Application"),
    tech_stack: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
    status: z
      .enum(["planned", "in_progress", "completed", "archived"])
      .default("in_progress"),
    start_date: optDate,
    end_date: optDate,
    contribution: optStr(2000),
    outcomes: optStr(2000),
    repo_url: optUrl,
    live_url: optUrl,
    github_repo_full_name: optStr(200),
    ai_summary: optStr(2000),
    is_featured: z.boolean().default(false),
    show_in_portfolio: z.boolean().default(false),
  })
  .refine(
    (p) => !p.start_date || !p.end_date || p.end_date >= p.start_date,
    { message: "End date cannot be earlier than start date.", path: ["end_date"] }
  );

export const projectUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    short_summary: optStr(400),
    description: optStr(4000),
    category: z.string().trim().min(1).max(80).optional(),
    tech_stack: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    status: z.enum(["planned", "in_progress", "completed", "archived"]).optional(),
    start_date: optDate,
    end_date: optDate,
    contribution: optStr(2000),
    outcomes: optStr(2000),
    repo_url: optUrl,
    live_url: optUrl,
    github_repo_full_name: optStr(200),
    ai_summary: optStr(2000),
    is_featured: z.boolean().optional(),
    show_in_portfolio: z.boolean().optional(),
  })
  .refine(
    (p) => !p.start_date || !p.end_date || p.end_date >= p.start_date,
    { message: "End date cannot be earlier than start date.", path: ["end_date"] }
  );

export const portfolioUpdateSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9][a-z0-9-]{2,60}$/,
      "Portfolio slug must be 3-61 chars using lowercase letters, numbers, and hyphens."
    )
    .optional(),
  is_public: z.boolean().optional(),
  headline: optStr(180),
  bio: optStr(2000),
  achievements: z.array(z.string().trim().min(1).max(240)).max(25).optional(),
  theme: z
    .enum(["editorial_ivory", "sage_minimal", "classic_academic"])
    .optional(),
  show_email: z.boolean().optional(),
  show_phone: z.boolean().optional(),
  show_college: z.boolean().optional(),
  show_course: z.boolean().optional(),
  show_skills: z.boolean().optional(),
  show_interests: z.boolean().optional(),
  show_career_goals: z.boolean().optional(),
  show_achievements: z.boolean().optional(),
  show_projects: z.boolean().optional(),
  show_education: z.boolean().optional(),
  show_experience: z.boolean().optional(),
  show_internships: z.boolean().optional(),
  show_certifications: z.boolean().optional(),
  section_order: z
    .array(
      z.enum([
        "about",
        "education",
        "skills",
        "experience",
        "internships",
        "projects",
        "certifications",
        "achievements",
      ])
    )
    .max(10)
    .optional(),
  social_links: z
    .object({
      github: optUrl,
      linkedin: optUrl,
      website: optUrl,
      twitter: optUrl,
    })
    .optional(),
});

// --- PRODUCTIVITY ---
export const taskExtendedCreateSchema = z.object({
  title: z.string().trim().min(1, "Task title is required.").max(200),
  description: optStr(2000),
  due_date: optDate,
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  category: z.string().trim().min(1).max(60).default("general"),
  is_deadline: z.boolean().default(false),
  status: z.enum(["pending", "in_progress", "completed"]).default("pending"),
  client_request_id: z.string().trim().max(100).optional(),
});

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: optStr(2000),
  due_date: optDate,
  priority: z.enum(["low", "medium", "high"]).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  is_deadline: z.boolean().optional(),
  status: z.enum(["pending", "in_progress", "completed"]).optional(),
});

const timeRegex = /^\d{2}:\d{2}(:\d{2})?$/;

export const scheduleCreateSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required.").max(160),
    category: z
      .enum(["study", "class", "project", "career", "personal", "deadline"])
      .default("study"),
    entry_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format."),
    start_time: z.string().regex(timeRegex, "Use HH:MM time format."),
    end_time: z.string().regex(timeRegex, "Use HH:MM time format."),
    location: optStr(120),
    notes: optStr(1000),
  })
  .refine((s) => s.end_time > s.start_time, {
    message: "End time must be after start time.",
    path: ["end_time"],
  });

export const scheduleUpdateSchema = z
  .object({
    title: z.string().trim().min(1).max(160).optional(),
    category: z
      .enum(["study", "class", "project", "career", "personal", "deadline"])
      .optional(),
    entry_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD date format.")
      .optional(),
    start_time: z.string().regex(timeRegex, "Use HH:MM time format.").optional(),
    end_time: z.string().regex(timeRegex, "Use HH:MM time format.").optional(),
    location: optStr(120),
    notes: optStr(1000),
  })
  .refine((s) => !s.start_time || !s.end_time || s.end_time > s.start_time, {
    message: "End time must be after start time.",
    path: ["end_time"],
  });

export const focusSessionCreateSchema = z.object({
  task_id: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(1, "Session title is required.").max(160),
  planned_minutes: z.coerce.number().int().min(1).max(240),
  actual_seconds: z.coerce.number().int().min(1, "Record at least 1 second of focus.").max(86400),
  status: z.enum(["completed", "cancelled"]).default("completed"),
  started_at: z.string().min(1),
  ended_at: z.string().optional(),
  notes: optStr(1000),
});

export function isMigrationMissingError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table") ||
    msg.includes("schema cache")
  );
}
